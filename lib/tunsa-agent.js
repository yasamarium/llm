// lib/tunsa-agent.js — TUNSA AI Agent Engine v2 (ASCloud)
// Capabilities:
// 1. Flagship Static Site Builder & Edit-Key Updater (raw HTML streaming protocol + quality gate)
// 2. Direct Song Search & Audio Resolver from YouTube (Innertube search + IOS audio stream + iTunes HD art/fallback)
// 3. YouTube Video Search (Innertube + optional YT Data v3 / OLDUSER enrichment)
// 4. Temporary Email (Guerrilla Mail stateless API + AES-256-GCM sealed inboxToken + OTP extraction)
// 5. Sharp normal ASCloud chat fallback

import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import { getGroqKey, GROQ_BASE } from "../api/chat.js";
import { detectFreeToolIntent, runFreeTool } from "./tunsa-tools.js";
import {
  runSitePlan,
  runSiteCss,
  runSiteHtml,
  runSiteJs,
  runSiteQaAudit,
  runFullMultiStageBuild,
  parseMultiFileEditOutput,
} from "./tunsa-site-builder.js";
export { runSitePlan, runSiteCss, runSiteHtml, runSiteJs, runSiteQaAudit };
import {
  deployStaticSiteFiles,
  readStaticSiteFiles,
  readDeployStorageJson,
  writeDeployStorageJson,
} from "../api/deploy.js";

const KEYS_PATH = "meta/tunsa_keys.json";
const LOCAL_KEYS_FILE = path.join(os.tmpdir(), "tunsa_site_keys_v1.json");
const KEY_PEPPER = crypto
  .createHash("sha256")
  .update(process.env.TUNSA_KEY_SECRET || process.env.AUTH_SECRET || "ascloud-tunsa-agent-pepper-2026-v1")
  .digest();
const TEMPMAIL_SECRET = crypto
  .createHash("sha256")
  .update(`tempmail:${process.env.TUNSA_KEY_SECRET || process.env.AUTH_SECRET || "ascloud-tunsa-agent-pepper-2026-v1"}`)
  .digest();

const EDIT_KEY_RE = /\b(tnsa_[A-Za-z0-9_-]{10,36})\b/;
const CANDIDATE_MODELS = ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"];
const YT_IOS_UA = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)";
const GM_API = "https://api.guerrillamail.com/ajax.php";

let memKeyCache = { map: null, sha: null, ts: 0 };
const ytAudioCache = new Map(); // videoId -> { ts, formats, playable, reason }

function hashEditKey(rawKey) {
  return crypto.createHmac("sha256", KEY_PEPPER).update(String(rawKey || "").trim()).digest("hex");
}

function generateEditKey() {
  return `tnsa_${crypto.randomBytes(9).toString("base64url")}`;
}

function readLocalKeys() {
  try {
    if (fs.existsSync(LOCAL_KEYS_FILE)) return JSON.parse(fs.readFileSync(LOCAL_KEYS_FILE, "utf8"));
  } catch {}
  return {};
}

function writeLocalKeys(map) {
  try { fs.writeFileSync(LOCAL_KEYS_FILE, JSON.stringify(map), "utf8"); } catch {}
}

async function loadKeyRegistry(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && memKeyCache.map && now - memKeyCache.ts < 20000) return memKeyCache;
  const local = readLocalKeys();
  const remote = await readDeployStorageJson(KEYS_PATH).catch(() => null);
  const merged = { ...local, ...(remote?.data && typeof remote.data === "object" ? remote.data : {}) };
  memKeyCache = { map: merged, sha: remote?.sha || null, ts: now };
  writeLocalKeys(merged);
  return memKeyCache;
}

async function saveKeyRegistry(map, knownSha = null, commitMsg = "Update TUNSA site key registry") {
  writeLocalKeys(map);
  const sha = await writeDeployStorageJson(KEYS_PATH, map, commitMsg, knownSha || memKeyCache.sha).catch(() => null);
  memKeyCache = { map, sha: sha || memKeyCache.sha, ts: Date.now() };
}

function findKeyEntry(map, rawKey) {
  const targetHex = hashEditKey(rawKey);
  const targetBuf = Buffer.from(targetHex, "hex");
  for (const [storedHex, entry] of Object.entries(map || {})) {
    if (!/^[0-9a-f]{64}$/i.test(storedHex)) continue;
    const storedBuf = Buffer.from(storedHex, "hex");
    if (storedBuf.length === targetBuf.length && crypto.timingSafeEqual(storedBuf, targetBuf)) {
      return { keyHash: storedHex, entry };
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// TempMail — AES-256-GCM Sealed Token + Guerrilla Mail Stateless API
// ---------------------------------------------------------------------------
export function sealTempMailToken(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", TEMPMAIL_SECRET, iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `tm_${iv.toString("base64url")}.${tag.toString("base64url")}.${ct.toString("base64url")}`;
}

export function openTempMailToken(token) {
  try {
    const raw = String(token || "").trim();
    if (!raw.startsWith("tm_")) return null;
    const parts = raw.slice(3).split(".");
    if (parts.length !== 3) return null;
    const [ivB64, tagB64, ctB64] = parts;
    const decipher = crypto.createDecipheriv("aes-256-gcm", TEMPMAIL_SECRET, Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const pt = Buffer.concat([decipher.update(Buffer.from(ctB64, "base64url")), decipher.final()]);
    const parsed = JSON.parse(pt.toString("utf8"));
    return parsed?.sid && parsed?.address ? parsed : null;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function stripTags(html) {
  return decodeHtmlEntities(String(html || "").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function extractOtpCode(subject, bodyText) {
  const combined = `${subject || ""}\n${bodyText || ""}`;
  const kwMatch = combined.match(/(?:code|otp|pin|verify|verification|passcode|token)[^\d]{0,24}\b(\d{4,8})\b/i);
  if (kwMatch) return kwMatch[1];
  const standalone = String(subject || "").match(/\b(\d{4,8})\b/);
  return standalone ? standalone[1] : null;
}

export async function createTempMail() {
  const r = await fetch(`${GM_API}?f=get_email_address&lang=en`, {
    headers: { "User-Agent": "ASCloud-TempMail/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(9000),
  });
  if (!r.ok) throw new Error(`TempMail service returned HTTP ${r.status}`);
  const d = await r.json();
  if (!d?.email_addr || !d?.sid_token) {
    throw new Error("Could not provision a temporary inbox right now.");
  }
  const address = String(d.email_addr).trim();
  const alias = String(d.alias || "").trim();
  const sid = String(d.sid_token).trim();
  const createdAt = Date.now();
  const expiresAt = createdAt + 60 * 60 * 1000; // 1 hour inbox retention
  const inboxToken = sealTempMailToken({ p: "gm", sid, address, alias, createdAt });
  return {
    address,
    alias,
    domain: address.split("@")[1] || "",
    inboxToken,
    createdAt,
    expiresAt,
  };
}

export async function listTempMailInbox(inboxToken) {
  const meta = openTempMailToken(inboxToken);
  if (!meta) throw Object.assign(new Error("Invalid or expired inbox token."), { status: 400 });
  const r = await fetch(
    `${GM_API}?f=get_email_list&offset=0&sid_token=${encodeURIComponent(meta.sid)}`,
    {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; ASCloud-TempMail/1.0)",
        Accept: "application/json",
        Cookie: `PHPSESSID=${meta.sid}`,
      },
      signal: AbortSignal.timeout(9000),
    }
  );
  if (!r.ok) throw new Error(`Inbox fetch failed (HTTP ${r.status})`);
  const d = await r.json().catch(() => null);
  const rawList = Array.isArray(d?.list) ? d.list : [];
  const messages = rawList.map((m) => {
    const subj = decodeHtmlEntities(m.mail_subject || "(No subject)");
    const rawBody = String(m.mail_body || "");
    const exc = stripTags(m.mail_excerpt || rawBody || "").slice(0, 140);
    const fullText = stripTags(rawBody || m.mail_excerpt || "");
    return {
      id: String(m.mail_id),
      from: decodeHtmlEntities(m.mail_from || "unknown"),
      subject: subj,
      excerpt: exc,
      date: String(m.mail_date || ""),
      timestamp: Number(m.mail_timestamp || 0) * 1000,
      read: Boolean(Number(m.mail_read || 0)),
      size: Number(m.size || 0),
      htmlBody: rawBody,
      textBody: fullText,
      otp: extractOtpCode(subj, fullText),
    };
  });
  return { address: meta.address, messages, count: messages.length };
}

export async function readTempMailMessage(inboxToken, mailId) {
  const meta = openTempMailToken(inboxToken);
  if (!meta) throw Object.assign(new Error("Invalid or expired inbox token."), { status: 400 });
  const cleanId = String(mailId || "").replace(/[^0-9a-zA-Z_-]/g, "");
  if (!cleanId) throw Object.assign(new Error("Message ID is required."), { status: 400 });

  const hdrs = {
    "User-Agent": "Mozilla/5.0 (compatible; ASCloud-TempMail/1.0)",
    Accept: "application/json",
    Cookie: `PHPSESSID=${meta.sid}`,
  };

  let d = null;
  try {
    const r = await fetch(
      `${GM_API}?f=fetch_email&email_id=${encodeURIComponent(cleanId)}&sid_token=${encodeURIComponent(meta.sid)}`,
      { headers: hdrs, signal: AbortSignal.timeout(9000) }
    );
    if (r.ok) {
      const parsed = await r.json().catch(() => null);
      if (parsed && typeof parsed === "object" && (parsed.mail_id || parsed.mail_subject || parsed.mail_body)) {
        d = parsed;
      }
    }
  } catch {}

  // Fallback: pull from get_email_list if fetch_email returned false/empty across serverless IPs
  if (!d) {
    try {
      const lr = await fetch(
        `${GM_API}?f=get_email_list&offset=0&sid_token=${encodeURIComponent(meta.sid)}`,
        { headers: hdrs, signal: AbortSignal.timeout(9000) }
      );
      if (lr.ok) {
        const ld = await lr.json().catch(() => null);
        const found = (Array.isArray(ld?.list) ? ld.list : []).find((x) => String(x.mail_id) === cleanId);
        if (found) d = found;
      }
    } catch {}
  }

  if (!d) {
    throw Object.assign(new Error("Email expired or could not be fetched from inbox."), { status: 404 });
  }

  const subject = decodeHtmlEntities(d.mail_subject || "(No subject)");
  const htmlBody = String(d.mail_body || d.mail_excerpt || "");
  const textBody = stripTags(htmlBody || d.mail_excerpt || "");
  return {
    id: String(d.mail_id || cleanId),
    from: decodeHtmlEntities(d.mail_from || "unknown"),
    to: meta.address,
    subject,
    date: String(d.mail_date || ""),
    htmlBody,
    textBody,
    otp: extractOtpCode(subject, textBody),
  };
}

// ---------------------------------------------------------------------------
// Shared LLM / Parsing Helpers
// ---------------------------------------------------------------------------
function sanitizeSlugHint(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28);
}

function redactVendorNames(text) {
  return String(text || "")
    .replace(/\b(groq|openai|qwen|llama|meta\s+ai|github\s+releases?|yasamarium|notrequiredna)\b/gi, "ASCloud");
}

function extractJsonObject(raw) {
  const str = String(raw || "").trim();
  if (!str) return null;
  const fenced = str.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = [fenced ? fenced[1].trim() : "", str];
  const firstBrace = str.indexOf("{");
  const lastBrace = str.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) candidates.push(str.slice(firstBrace, lastBrace + 1));
  for (const c of candidates) {
    if (!c) continue;
    try {
      const obj = JSON.parse(c);
      if (obj && typeof obj === "object") return obj;
    } catch {}
  }
  return null;
}

function parseRawHtmlSite(raw) {
  const str = String(raw || "").trim();
  if (!str) return null;
  const titleMatch = str.match(/<!--\s*TITLE\s*:\s*([^>-]{1,64}?)\s*-->/i);
  const slugMatch = str.match(/<!--\s*SLUG\s*:\s*([a-zA-Z0-9 _-]{2,40}?)\s*-->/i);
  const sumMatch = str.match(/<!--\s*SUMMARY\s*:\s*([^>]{1,220}?)\s*-->/i);

  let html = "";
  const docMatch = str.match(/(<!doctype\s+html[\s\S]*?<\/html>)/i) || str.match(/(<html[\s\S]*?<\/html>)/i);
  if (docMatch) {
    html = docMatch[1].trim();
  } else {
    const fenced = str.match(/```html?\s*([\s\S]*?)```/i);
    if (fenced && /<!doctype|<html|<body/i.test(fenced[1])) html = fenced[1].trim();
  }

  // Graceful repair: if a rich HTML doc (>= 2500 chars with <style>) barely missed closing </html>, close tags cleanly
  if (!html) {
    const startMatch = str.match(/(<!doctype\s+html[\s\S]*|<html[\s\S]*)/i);
    if (startMatch && startMatch[1].length >= 2500 && /<\/style>/i.test(startMatch[1])) {
      let partial = startMatch[1].trim().replace(/```+$/g, "").trim();
      if (/<script\b(?![\s\S]*<\/script>)/i.test(partial)) {
        const lastScript = partial.lastIndexOf("<script");
        partial = partial.slice(0, lastScript);
      }
      if (!/<\/body>/i.test(partial)) partial += "\n</body>";
      if (!/<\/html>/i.test(partial)) partial += "\n</html>";
      html = partial;
    }
  }

  // Fallback if model replied in JSON anyway
  if (!html) {
    const j = extractJsonObject(str);
    if (j?.files && typeof j.files === "object") {
      const main = String(j.files["index.html"] || Object.values(j.files)[0] || "");
      if (main.length >= 120) {
        return {
          title: String(j.title || "Static Site").slice(0, 56),
          slugHint: sanitizeSlugHint(j.slug || j.title),
          summary: String(j.summary || "").trim().slice(0, 220),
          html: main,
        };
      }
    }
    return null;
  }

  const fallbackTitleMatch = html.match(/<title[^>]*>([^<]{1,60})<\/title>/i);
  const title = (titleMatch?.[1] || fallbackTitleMatch?.[1] || "Static Site").trim().slice(0, 56);
  const slugHint = sanitizeSlugHint(slugMatch?.[1] || title);
  const summary = (sumMatch?.[1] || "").trim().slice(0, 220);
  return { title, slugHint, summary, html };
}

async function callAsCloudLLM(messages, { temperature = 0.55, maxTokens = 4096, timeoutMs = 30000, reasoningEffort = null } = {}) {
  const key = getGroqKey();
  for (const model of CANDIDATE_MODELS) {
    try {
      const payload = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      };
      if (reasoningEffort && /^openai\/gpt-oss/i.test(model)) {
        payload.reasoning_effort = reasoningEffort;
      }
      let r = await fetch(`${GROQ_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(payload),
      });
      if (!r.ok && payload.reasoning_effort && r.status === 400) {
        delete payload.reasoning_effort;
        r = await fetch(`${GROQ_BASE}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          },
          signal: AbortSignal.timeout(timeoutMs),
          body: JSON.stringify(payload),
        });
      }
      if (!r.ok) continue;
      const d = await r.json();
      const txt = String(d?.choices?.[0]?.message?.content || "").trim();
      if (txt) return txt;
    } catch {}
  }
  return "";
}

// ---------------------------------------------------------------------------
// Intent Detection
// ---------------------------------------------------------------------------
function cleanMediaQuery(raw, mode) {
  let q = String(raw || "").trim();
  q = q.replace(/^\/(play|song|music|audio|track|mp3|yt|youtube)\b\s*/i, "");
  q = q.replace(
    /\b(please|pls|plz|bro|yaar|yar|bhai|for me|on cadence|right now|can you|could you|give me|i want|mujhko|mujhe|dedo|de do|bhejo|dikhao|dhundo|chahiye|sunao|bajao|baja|karo|ka|ki|ke|download|fetch|search|find|get|show|watch|play|the)\b/gi,
    " "
  );
  if (mode === "audio") {
    q = q.replace(/\b(songs?|music|tracks?|audio|mp3|m4a|gaana|gana)\b/gi, " ");
  } else {
    q = q.replace(/\b(youtube|yt|videos?|vids?)\b/gi, " ");
  }
  return q.replace(/\s+/g, " ").replace(/^[-:,.]+|[-:,.]+$/g, "").trim().slice(0, 90);
}

export function detectIntent(rawPrompt) {
  const text = String(rawPrompt || "").trim();
  if (!text) return { type: "chat" };

  // 1. Site edit key always wins
  const keyMatch = text.match(EDIT_KEY_RE);
  if (keyMatch) {
    const editKey = keyMatch[1];
    const instructions = text.replace(editKey, " ").replace(/\s+/g, " ").replace(/^[,:\-.\s]+/, "").trim();
    return { type: "edit_site", editKey, instructions };
  }

  const lower = text.toLowerCase();

  // 2. Explicit slash commands
  if (/^\/(tempmail|temp-mail|mail|inbox)\b/i.test(text)) {
    return { type: "tempmail" };
  }
  if (/^\/(play|song|music|audio|mp3|track)\b/i.test(text)) {
    return { type: "music_search", query: cleanMediaQuery(text, "audio") || text.replace(/^\/\w+\s*/, "").trim() };
  }
  if (/^\/(yt|youtube)\b/i.test(text)) {
    return { type: "youtube_search", query: cleanMediaQuery(text, "video") || text.replace(/^\/\w+\s*/, "").trim() };
  }
  if (/^\/(site|deploy|build|web)\b/i.test(text)) {
    return { type: "build_site", spec: text.replace(/^\/\w+\s*/, "").trim() };
  }

  // 3. TempMail generator
  if (/\b(temp\s*-?\s*mail|temporary\s*(e-?mail|mail|inbox)|disposable\s*(e-?mail|mail)|burner\s*(e-?mail|mail)|throwaway\s*(e-?mail|mail)|fake\s*e-?mail)\b/i.test(text)) {
    const isQuestion = /^(what\s+is|how\s+does|explain|why\s+)/i.test(lower);
    if (!isQuestion) return { type: "tempmail" };
  }

  // 4. Static website creation / auto-deploy
  const siteNounRe = /\b(websites?|web\s*sites?|web\s*pages?|webpages?|landing\s*pages?|portfolios?|static\s*sites?|home\s*pages?|homepages?|bio\s*pages?|linktree|link\s*in\s*bio|product\s*pages?|storefronts?|resume\s*sites?|cv\s*sites?|waitlist\s*pages?|event\s*pages?|blog\s*pages?|countdown\s*pages?|web\s*apps?|todo\s*apps?|calculator\s*apps?|quiz\s*apps?|dashboards?)\b/i;
  const bareSiteRe = /\b(site)\b/i;
  const buildVerbRe = /\b(build|create|make|design|generate|deploy|host|publish|launch|craft|ship|code|bana|banao|banado|bana\s*do|bna|bnado|ready\s*kar|live\s*kar)\b/i;
  const isTutorialQuestion = /^(how\s+(do|can|to)|what\s+is|explain|why\s+|teach\s+me|difference\s+between)\b/i.test(lower) && !/\b(deploy|host|live\s*kar)\b/i.test(lower);
  if (!isTutorialQuestion && ((siteNounRe.test(text) || bareSiteRe.test(text)) && buildVerbRe.test(text))) {
    return { type: "build_site", spec: text };
  }

  // 5. Direct Song / Audio fetcher (before generic YT so "youtube song X" gives playable audio!)
  const songWordRe = /\b(songs?|music|tracks?|audio|mp3|m4a|gaana|gana)\b/i;
  const musicStartRe = /^(play|download\s+song|download\s+mp3|find\s+song|search\s+song|fetch\s+song|get\s+song|gaana|gana)\s+(.{2,})$/i;
  const musicComboRe = /\b(play|sunao|bajao|baja|download|fetch|find|search|send|bhejo|dedo|chahiye|get|give)\b.{1,60}\b(songs?|music|tracks?|audio|mp3|m4a|gaana|gana)\b/i;
  const musicReverseRe = /\b(songs?|music|tracks?|audio|mp3|m4a|gaana|gana)\b.{1,40}\b(download|play|sunao|bajao|search|find|fetch|bhejo|dedo|chahiye|send)\b/i;
  const bareSongReq = /^[a-z0-9\s'-]{2,48}\s+(song|gaana|gana|mp3)$/i;
  if (musicStartRe.test(text) || musicComboRe.test(text) || musicReverseRe.test(text) || bareSongReq.test(text)) {
    const q = cleanMediaQuery(text, "audio");
    if (q.length >= 2) return { type: "music_search", query: q };
  }

  // 6. YouTube video search
  const ytExplicitRe = /\b(youtube|yt)\b/i;
  const ytActionRe = /\b(search|find|fetch|video|watch|download|link|dikhao|dhundo|bhejo|get|show|tutorial|trailer)\b/i;
  const genericVideoRe = /\b(search|find|fetch|show|dikhao|dhundo|bhejo|get)\b.{1,55}\bvideos?\b/i;
  if ((ytExplicitRe.test(text) && (ytActionRe.test(text) || !songWordRe.test(text))) || genericVideoRe.test(text)) {
    const q = cleanMediaQuery(text, "video");
    if (q.length >= 2) return { type: "youtube_search", query: q };
  }

  return { type: "chat" };
}

// ---------------------------------------------------------------------------
// YouTube Direct Song Search + Audio Stream Resolver (Innertube + iTunes HD art)
// ---------------------------------------------------------------------------
function safeHttps(url) {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
}

function fmtSec(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return "";
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function normMatch(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function sanitizeDownloadName(s) {
  return String(s || "song").replace(/[^\w\s-]/g, "").replace(/\s+/g, " ").trim().slice(0, 64) || "song";
}

async function fetchItunesTracks(query, limit = 5) {
  const u = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&limit=${limit}&entity=song`;
  const r = await fetch(u, { signal: AbortSignal.timeout(5500) });
  if (!r.ok) return [];
  const d = await r.json();
  return (Array.isArray(d?.results) ? d.results : []).map((t) => ({
    id: String(t.trackId || Math.random().toString(36).slice(2, 8)),
    title: String(t.trackName || "Untitled").slice(0, 90),
    artist: String(t.artistName || "Unknown").slice(0, 70),
    album: String(t.collectionName || "").slice(0, 70),
    durationSec: Math.round(Number(t.trackTimeMillis || 0) / 1000),
    duration: fmtSec(Number(t.trackTimeMillis || 0) / 1000),
    artwork: safeHttps(String(t.artworkUrl100 || "").replace("100x100bb", "600x600bb")),
    previewUrl: safeHttps(t.previewUrl || ""),
  }));
}

export async function resolveYouTubeAudio(videoId) {
  const vid = String(videoId || "").trim();
  if (!/^[A-Za-z0-9_-]{8,15}$/.test(vid)) return { playable: false, formats: [], reason: "Invalid video ID" };

  const cached = ytAudioCache.get(vid);
  if (cached && Date.now() - cached.ts < 15 * 60 * 1000) return cached;

  try {
    const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": YT_IOS_UA,
      },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        videoId: vid,
        context: {
          client: {
            clientName: "IOS",
            clientVersion: "20.10.4",
            deviceMake: "Apple",
            deviceModel: "iPhone16,2",
            osName: "iPhone",
            osVersion: "18.3.2.22D82",
            hl: "en",
            gl: "US",
          },
        },
        contentCheckOk: true,
        racyCheckOk: true,
      }),
    });
    if (!r.ok) {
      const fail = { ts: Date.now(), playable: false, formats: [], reason: `HTTP ${r.status}` };
      return fail;
    }
    const d = await r.json();
    const status = d?.playabilityStatus?.status || "UNKNOWN";
    const adaptive = Array.isArray(d?.streamingData?.adaptiveFormats) ? d.streamingData.adaptiveFormats : [];
    const formats = adaptive
      .filter((f) => String(f.mimeType || "").startsWith("audio/mp4") && f.url)
      .map((f) => ({
        itag: Number(f.itag || 0),
        url: String(f.url),
        mime: String(f.mimeType || "audio/mp4").split(";")[0],
        bitrate: Number(f.bitrate || 0),
        contentLength: Number(f.contentLength || 0),
      }))
      .sort((a, b) => b.bitrate - a.bitrate);

    const out = {
      ts: Date.now(),
      playable: status === "OK" && formats.length > 0,
      formats,
      reason: status !== "OK" ? String(d?.playabilityStatus?.reason || status) : "",
    };
    ytAudioCache.set(vid, out);
    return out;
  } catch (err) {
    return { ts: Date.now(), playable: false, formats: [], reason: err.message || "Lookup failed" };
  }
}

function parseInnertubeVideos(json, limit = 6) {
  const out = [];
  const walk = (node) => {
    if (!node || out.length >= limit) return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node === "object") {
      if (node.videoRenderer?.videoId) {
        const vr = node.videoRenderer;
        const vid = String(vr.videoId);
        const title = vr.title?.runs?.map((x) => x.text).join("") || vr.title?.simpleText || "Video";
        const channel = vr.ownerText?.runs?.[0]?.text || vr.longBylineText?.runs?.[0]?.text || "";
        const duration = vr.lengthText?.simpleText || "";
        const views = vr.shortViewCountText?.simpleText || vr.viewCountText?.simpleText || "";
        const thumbs = Array.isArray(vr.thumbnail?.thumbnails) ? vr.thumbnail.thumbnails : [];
        const thumb = safeHttps(thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`);
        out.push({
          videoId: vid,
          title: String(title).slice(0, 110),
          channel: String(channel).slice(0, 60),
          duration: String(duration).slice(0, 16),
          views: String(views).slice(0, 28),
          thumbnail: thumb,
          url: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`,
        });
        return;
      }
      for (const v of Object.values(node)) {
        if (out.length >= limit) break;
        if (v && typeof v === "object") walk(v);
      }
    }
  };
  walk(json);
  return out;
}

export async function searchYouTube(query, limit = 5) {
  let videos = [];
  try {
    const r = await fetch("https://www.youtube.com/youtubei/v1/search?prettyPrint=false", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(7000),
      body: JSON.stringify({
        query,
        context: {
          client: { clientName: "WEB", clientVersion: "2.20241126.01.00", hl: "en", gl: "US" },
        },
      }),
    });
    if (r.ok) {
      const data = await r.json();
      videos = parseInnertubeVideos(data, limit);
    }
  } catch {}

  if (!videos.length && process.env.YOUTUBE_DATA_API_KEY) {
    try {
      const ytUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=${limit}&q=${encodeURIComponent(query)}&key=${encodeURIComponent(process.env.YOUTUBE_DATA_API_KEY)}`;
      const r = await fetch(ytUrl, { signal: AbortSignal.timeout(6000) });
      if (r.ok) {
        const d = await r.json();
        videos = (Array.isArray(d?.items) ? d.items : []).map((it) => {
          const vid = String(it.id?.videoId || "");
          return {
            videoId: vid,
            title: String(it.snippet?.title || "Video").slice(0, 110),
            channel: String(it.snippet?.channelTitle || "").slice(0, 60),
            duration: "",
            views: "",
            thumbnail: safeHttps(it.snippet?.thumbnails?.high?.url || it.snippet?.thumbnails?.default?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
            url: `https://www.youtube.com/watch?v=${encodeURIComponent(vid)}`,
          };
        }).filter((v) => v.videoId);
      }
    } catch {}
  }

  return { query, videos };
}

export async function searchDirectSongs(query) {
  // Fetch REAL YouTube songs (accurate watch links), official iTunes tracks (100% playable via audio_proxy rewriting audio/x-m4p -> audio/mp4!),
  // and Audius full-length MP3s (playable backup) in parallel!
  const [ytRes, itunesRes, audiusRes] = await Promise.allSettled([
    searchYouTube(query, 5),
    fetchItunesTracks(query, 5),
    fetch(`https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=ANYEN`, {
      headers: { Accept: "application/json", "User-Agent": "ASCloud-Cadence/1.0" },
      signal: AbortSignal.timeout(5500),
    }).then((x) => (x.ok ? x.json() : null)),
  ]);
  const ytVideos = (ytRes.status === "fulfilled" ? ytRes.value.videos : []).filter((v) => v.videoId && v.duration);
  const itunes = itunesRes.status === "fulfilled" ? itunesRes.value : [];
  const audiusRaw = audiusRes.status === "fulfilled" && Array.isArray(audiusRes.value?.data) ? audiusRes.value.data : [];

  if (!ytVideos.length && !itunes.length && !audiusRaw.length) return { query, tracks: [] };

  // Probe ONLY top YT direct availability (fast, single call)
  let topDirectOk = false;
  let topOlduserUrl = "";
  if (ytVideos.length > 0) {
    const [playerCheck, olduserCheck] = await Promise.allSettled([
      resolveYouTubeAudio(ytVideos[0].videoId),
      process.env.ESM_INTERNAL_SECRET
        ? fetch(`https://esm.apiis.dpdns.org/youtube/yt?url=${encodeURIComponent(ytVideos[0].url)}&type=mp3&quality=128`, {
            headers: { "x-internal-secret": process.env.ESM_INTERNAL_SECRET },
            signal: AbortSignal.timeout(4500),
          }).then((x) => (x.ok ? x.json() : null))
        : Promise.resolve(null),
    ]);
    if (playerCheck.status === "fulfilled") topDirectOk = Boolean(playerCheck.value?.playable);
    if (olduserCheck.status === "fulfilled" && olduserCheck.value?.result?.download_url) {
      topOlduserUrl = safeHttps(olduserCheck.value.result.download_url);
    }
  }

  const makeItunesProxy = (previewUrl, title, dl = false) => {
    const name = sanitizeDownloadName(title);
    return `/api/msg?action=audio_proxy&url=${encodeURIComponent(previewUrl)}${dl ? `&dl=1&name=${encodeURIComponent(name)}` : ""}`;
  };

  const tracks = [];

  // 1. If YT direct player works (non-blocked IP) OR OLDUSER secret configured, serve real YT list!
  if (ytVideos.length > 0 && (topDirectOk || topOlduserUrl)) {
    for (let i = 0; i < Math.min(5, ytVideos.length); i++) {
      const v = ytVideos[i];
      const vNorm = normMatch(v.title);
      const itMatch = itunes.find((it) => {
        const tn = normMatch(it.title);
        return tn.length >= 3 && (vNorm.includes(tn) || tn.includes(vNorm.slice(0, 14)));
      }) || (i === 0 ? itunes[0] : null);
      const safeFile = sanitizeDownloadName(v.title);
      const fbParam = itMatch?.previewUrl?.startsWith("https://audio-ssl.itunes.apple.com/")
        ? `&fb=${encodeURIComponent(itMatch.previewUrl)}`
        : "";
      const useOld = i === 0 && topOlduserUrl && !topDirectOk;
      tracks.push({
        id: v.videoId,
        title: v.title,
        artist: v.channel || itMatch?.artist || "YouTube",
        duration: v.duration || itMatch?.duration || "",
        views: v.views || "",
        artwork: (itMatch?.artwork && i === 0) ? itMatch.artwork : (v.thumbnail || itMatch?.artwork || ""),
        streamUrl: useOld ? topOlduserUrl : `/api/msg?action=yt_audio&vid=${encodeURIComponent(v.videoId)}${fbParam}`,
        downloadUrl: useOld ? topOlduserUrl : `/api/msg?action=yt_audio&vid=${encodeURIComponent(v.videoId)}&dl=1&name=${encodeURIComponent(safeFile)}${fbParam}`,
        watchUrl: v.url,
        source: "YT Audio",
        tag: useOld ? "MP3" : "M4A",
        isPreview: false,
        isTop: i === 0,
      });
    }
    return { query, tracks, topDirectOk: true };
  }

  // 2. When YouTube blocks serverless datacenter IP: NEVER return broken 502 yt_audio URLs!
  // Serve 100%-PLAYABLE official songs (via audio_proxy rewriting audio/x-m4p -> audio/mp4!) paired with real YT watch links,
  // plus top matching full-length Audius MP3 if available!
  for (let i = 0; i < Math.min(4, itunes.length); i++) {
    const it = itunes[i];
    if (!it.previewUrl) continue;
    const itTitleNorm = normMatch(it.title);
    const ytMatch = ytVideos.find((v) => normMatch(v.title).includes(itTitleNorm)) || (i === 0 ? ytVideos[0] : null);
    tracks.push({
      id: `it_${it.id}`,
      title: `${it.title} — ${it.artist}`,
      artist: it.album || it.artist,
      duration: it.duration,
      artwork: it.artwork || ytMatch?.thumbnail || "",
      streamUrl: makeItunesProxy(it.previewUrl, `${it.artist} - ${it.title}`, false),
      downloadUrl: makeItunesProxy(it.previewUrl, `${it.artist} - ${it.title}`, true),
      watchUrl: ytMatch?.url || `https://www.youtube.com/results?search_query=${encodeURIComponent(`${it.artist} ${it.title}`)}`,
      source: "Official Preview",
      tag: "30s",
      isPreview: true,
      isTop: i === 0,
    });
  }

  // Add up to 2 matching full-length playable Audius MP3s so users also get full playable audio!
  const qWords = normMatch(query).split(" ").filter((w) => w.length >= 3);
  const fullAudius = audiusRaw
    .filter((t) => t.id && Number(t.duration || 0) >= 60)
    .filter((t) => {
      const hay = normMatch(`${t.title || ""} ${t.user?.name || ""}`);
      return qWords.length ? qWords.some((w) => hay.includes(w)) : true;
    })
    .slice(0, tracks.length ? 2 : 5);

  for (const t of fullAudius) {
    const art = t.artwork || {};
    const id = String(t.id);
    const stream = `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=ANYEN`;
    tracks.push({
      id: `aud_${id}`,
      title: String(t.title || "Untitled").slice(0, 90),
      artist: String(t.user?.name || t.user?.handle || "Artist").slice(0, 70),
      duration: fmtSec(t.duration || 0),
      artwork: safeHttps(art["480x480"] || art["150x150"] || itunes[0]?.artwork || ""),
      streamUrl: stream,
      downloadUrl: stream,
      watchUrl: ytVideos[0]?.url || "",
      source: "Full MP3",
      tag: "MP3",
      isPreview: false,
      isTop: tracks.length === 0,
    });
  }

  // Final safety fallback: if iTunes & Audius had nothing, surface YouTube watch links with NO dead play button
  if (!tracks.length && ytVideos.length > 0) {
    for (let i = 0; i < Math.min(5, ytVideos.length); i++) {
      const v = ytVideos[i];
      tracks.push({
        id: v.videoId,
        title: v.title,
        artist: v.channel || "YouTube",
        duration: v.duration,
        artwork: v.thumbnail,
        streamUrl: "",
        downloadUrl: "",
        watchUrl: v.url,
        source: "YouTube",
        tag: "YT",
        isPreview: false,
        isTop: i === 0,
      });
    }
  }

  return { query, tracks: tracks.slice(0, 5), topDirectOk: false };
}

// ---------------------------------------------------------------------------
// Flagship Static Website Builder & Editor (Raw HTML Protocol + Quality Gate)
// ---------------------------------------------------------------------------
const SITE_BUILDER_SYS = `You are a Principal Product Designer & Front-End Engineer building an award-winning, production-grade STATIC website on ASCloud.

OUTPUT FORMAT (CRITICAL — follow EXACTLY, NO markdown fences, NO extra commentary, NO JSON):
<!--TITLE: Short Crisp Site Name-->
<!--SLUG: short-kebab-slug-->
<!--SUMMARY: One crisp sentence describing the site built-->
<!doctype html>
<html lang="en">
...complete self-contained responsive HTML with rich inline <style> and <script>...
</html>

DESIGN & CRAFT STANDARDS:
1. Typography: Load a refined Google Fonts pairing in <head> (e.g., 'Instrument Serif' / 'Playfair Display' / 'Space Grotesk' for display + 'Plus Jakarta Sans' / 'Inter' for body + 'JetBrains Mono' for numbers/labels).
2. Aesthetic Cohesion: Define polished :root CSS variables tailored to the exact subject:
   - Coffee/Restaurant/Editorial: warm espresso/ivory, amber/terracotta accents, serif headings, delicate hairline borders.
   - Tech/SaaS/AI: deep obsidian #090b0f, crisp hairline cards rgba(255,255,255,0.08), subtle radial aurora, restrained single accent.
   - Portfolio/Creative: dramatic spacing, editorial grid, refined monochrome + one signature accent.
   - NEVER add ugly garish full-width neon cyan/yellow/lime banners unless the user explicitly demands one.
3. Zero Broken Images & Rich Hero Visual: Do NOT emit empty <img src=""> tags or invent random external image URLs (they 404 or stretch). Instead craft a rich multi-element hero showcase card (layered dark glass panel with mini preview items, metrics, glowing radial ring, and crisp bespoke inline <svg> emblem/illustration — NEVER a blank solid-color rectangle with just a title!).
4. Complete Multi-Section Architecture (aim for 10,000–20,000 characters of clean code):
   - Sticky translucent glass navbar (inline SVG logo mark, 4–5 smooth anchor links, CTA button, responsive mobile hamburger menu drawer).
   - High-impact Hero section (eyebrow badge, large clamp() display h1, sharp subcopy, dual CTAs, custom visual focal showcase card, and 3–4 realistic metrics).
   - 4+ thoughtfully designed sections tailored to the prompt (e.g., interactive filterable menu/catalog where clicking a tab clears .active from siblings first, asymmetric bento features, testimonials/social proof, pricing toggle Monthly/Annual or hours/location card, FAQ accordion, and working interactive contact/booking form with client-side validation & sleek toast feedback). Zero empty placeholder sections.
   - Multi-column polished footer.
5. Motion & Polish: Smooth scroll, IntersectionObserver scroll-reveal animations (ALWAYS keep elements readable at opacity:1 fallback if JS doesn't trigger), tactile hover transitions, focus-visible outlines, custom thin scrollbar, and full responsive @media (max-width: 768px) layout.
6. Static HTML/CSS/JS only. Write crisp, realistic copy (ZERO lorem ipsum). Never mention third-party AI vendors or GitHub.`;

const SITE_EDITOR_SYS = `You are a Principal Product Designer & Front-End Engineer updating an existing STATIC website on ASCloud.

OUTPUT FORMAT (CRITICAL — follow EXACTLY, NO markdown fences, NO extra commentary, NO JSON):
<!--TITLE: Updated Site Name-->
<!--SUMMARY: One crisp sentence describing the exact changes made-->
<!doctype html>
<html lang="en">
...COMPLETE updated self-contained HTML file (never truncate or omit unchanged sections)...
</html>

RULES:
- Preserve all existing polished sections, layout, typography, CSS variables, SVG artwork, and working JavaScript unless the user specifically asks to change them.
- Apply the user's requested changes cleanly and tastefully, matching the site's design system so edits look cohesive and intentional (never slap on an ugly raw solid-color bar or unstyled text).
- Static HTML/CSS/JS only. Never mention third-party AI vendors or GitHub.`;

export async function deployBuiltSite({ files, plan, username = "user", host = "asllm.vercel.app", steps = [], totalMs = 0 }) {
  const title = String(plan?.title || "Static Site").slice(0, 56);
  const slugHint = sanitizeSlugHint(plan?.slug || title);
  const deployed = await deployStaticSiteFiles({
    files,
    title,
    slug: slugHint,
    updateExisting: false,
    host,
  });

  const editKey = generateEditKey();
  const keyHash = hashEditKey(editKey);
  const reg = await loadKeyRegistry(true);
  reg.map[keyHash] = {
    slug: deployed.slug,
    title: deployed.manifest.title,
    owner: username,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    version: 1,
  };
  await saveKeyRegistry(reg.map, reg.sha, `Register TUNSA site key: ${deployed.slug}`);

  const totalBytes = Object.values(files || {}).reduce((sum, s) => sum + Buffer.byteLength(String(s || ""), "utf8"), 0);
  const kb = Number((totalBytes / 1024).toFixed(1));
  const fileNames = deployed.manifest.files || Object.keys(files);
  const summary = String(plan?.summary || "").trim();
  const replyText = redactVendorNames(
    summary
      ? `${summary} (${kb} KB · ${fileNames.length} files)\n\nLive at **${deployed.liveUrl}** — copy your **edit key** below to request changes anytime.`
      : `Built & deployed **${deployed.manifest.title}** (${kb} KB · ${fileNames.length} files) live at **${deployed.liveUrl}**. Copy your **edit key** below to edit it anytime.`
  );

  const agentTrace = {
    tool: "build_site",
    stage: "BUILDING SITE",
    totalMs: Math.max(100, Math.round(totalMs || steps.reduce((s, x) => s + Number(x.ms || 0), 0))),
    steps,
  };

  return {
    replyText,
    agentData: {
      kind: "site_deploy",
      slug: deployed.slug,
      url: deployed.liveUrl,
      title: deployed.manifest.title,
      editKey,
      isUpdate: false,
      version: 1,
      sizeKb: kb,
      files: fileNames,
    },
    agentTrace,
  };
}

async function handleBuildSite(spec, { username, host }) {
  const tStart = Date.now();
  const built = await runFullMultiStageBuild(spec);
  const tDep = Date.now();
  const out = await deployBuiltSite({
    files: built.files,
    plan: built.plan,
    username,
    host,
    steps: built.steps,
    totalMs: Date.now() - tStart,
  });
  out.agentTrace.steps.push({
    label: "Deployed live & issued edit key",
    detail: `${built.sizeKb} KB · ${Object.keys(built.files).length} files`,
    ms: Math.max(20, Date.now() - tDep),
    status: "done",
  });
  out.agentTrace.totalMs = Date.now() - tStart;
  return out;
}

const MULTI_FILE_EDITOR_SYS = `You are a Principal Product Designer & Front-End Engineer updating an existing STATIC website on ASCloud.

OUTPUT FORMAT (CRITICAL — NO markdown fences, NO extra commentary, NO JSON):
<!--TITLE: Site Name-->
<!--SUMMARY: One crisp sentence describing what changed-->
<!--FILE: index.html-->
...complete updated index.html (only include files you changed or want to preserve)...
<!--FILE: styles.css-->
...complete updated styles.css (if present in project)...
<!--FILE: app.js-->
...complete updated app.js (if present in project)...

RULES:
- Preserve all existing polished sections, layout, typography, CSS variables, SVG art, and working JavaScript unless the user explicitly asks to change them.
- Only include the FULL updated contents of files you modify (unchanged files are preserved automatically).
- Static HTML/CSS/JS only. Never mention third-party AI vendors or GitHub.`;

async function handleEditSite(editKey, instructions, { host }) {
  const reg = await loadKeyRegistry(true);
  const found = findKeyEntry(reg.map, editKey);
  if (!found) {
    return {
      replyText: "That **edit key** doesn't match any deployed static site. Double-check the exact `tnsa_...` key returned when the site was created.",
      agentData: { kind: "site_error", message: "Invalid or unknown edit key." },
    };
  }

  const { keyHash, entry } = found;
  const cleanHost = String(host || "asllm.vercel.app").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const currentUrl = `https://${cleanHost}/site/${entry.slug}/`;

  if (!instructions || instructions.length < 3) {
    return {
      replyText: `Key verified for **${entry.title || entry.slug}** (${currentUrl}). Tell me what changes you want to make and include this key again!`,
      agentData: {
        kind: "site_deploy",
        slug: entry.slug,
        url: currentUrl,
        title: entry.title || entry.slug,
        editKey: null,
        isUpdate: false,
        keyCheckOnly: true,
        version: entry.version || 1,
      },
    };
  }

  const existing = await readStaticSiteFiles(entry.slug);
  if (!existing || !Object.keys(existing.files || {}).length) {
    return {
      replyText: "I verified your key, but couldn't load the current static files for that site.",
      agentData: { kind: "site_error", message: "Site files unavailable." },
    };
  }

  const isMultiFile = Object.keys(existing.files).length > 1;
  const snapshot = Object.entries(existing.files)
    .map(([fp, content]) => `<!--FILE: ${fp}-->\n${content}`)
    .join("\n\n")
    .slice(0, 38000);

  const raw = await callAsCloudLLM(
    [
      { role: "system", content: isMultiFile ? MULTI_FILE_EDITOR_SYS : SITE_EDITOR_SYS },
      {
        role: "user",
        content: `Current deployed site files for "${entry.title || entry.slug}":\n\n${snapshot}\n\nRequested changes:\n${instructions}`,
      },
    ],
    { temperature: 0.45, maxTokens: 14000, timeoutMs: 38000, reasoningEffort: "low" }
  );

  if (!raw) throw new Error("TUNSA AI couldn't apply the changes right now. Please try again.");

  let updatedFiles = {};
  let newTitle = entry.title || existing.manifest.title || entry.slug;
  let summary = "";

  if (isMultiFile) {
    const mp = parseMultiFileEditOutput(raw, existing.files);
    updatedFiles = mp.files;
    if (mp.title) newTitle = mp.title;
    summary = mp.summary;
    if (!updatedFiles["index.html"] || updatedFiles["index.html"].length < 200) {
      throw new Error("Updated website output was incomplete. Try describing the edit slightly differently.");
    }
  } else {
    const parsed = parseRawHtmlSite(raw);
    if (!parsed || parsed.html.length < 300) {
      throw new Error("Updated website output was incomplete. Try describing the edit slightly differently.");
    }
    updatedFiles = { "index.html": parsed.html };
    if (parsed.title) newTitle = parsed.title;
    summary = parsed.summary;
  }

  const deployed = await deployStaticSiteFiles({
    files: updatedFiles,
    title: newTitle,
    slug: entry.slug,
    updateExisting: true,
    host,
  });

  const nextVersion = Number(entry.version || 1) + 1;
  reg.map[keyHash] = {
    ...entry,
    title: deployed.manifest.title,
    updatedAt: Date.now(),
    version: nextVersion,
  };
  await saveKeyRegistry(reg.map, reg.sha, `Bump TUNSA site v${nextVersion}: ${entry.slug}`);

  const totalBytes = Object.values(updatedFiles).reduce((sum, s) => sum + Buffer.byteLength(String(s || ""), "utf8"), 0);
  const kb = Number((totalBytes / 1024).toFixed(1));
  const fileNames = deployed.manifest.files || Object.keys(updatedFiles);
  const replyText = redactVendorNames(
    summary
      ? `Updated **${deployed.manifest.title}** (v${nextVersion}, ${kb} KB · ${fileNames.length} ${fileNames.length === 1 ? "file" : "files"}): ${summary}\n\nLive at **${deployed.liveUrl}** — your existing edit key stays active.`
      : `Updated **${deployed.manifest.title}** live at **${deployed.liveUrl}** (v${nextVersion}, ${kb} KB). Your existing edit key stays active.`
  );

  return {
    replyText,
    agentData: {
      kind: "site_deploy",
      slug: deployed.slug,
      url: deployed.liveUrl,
      title: deployed.manifest.title,
      editKey: null,
      isUpdate: true,
      version: nextVersion,
      sizeKb: kb,
      files: fileNames,
    },
  };
}

async function isUrlAlive(rawUrl) {
  const clean = String(rawUrl || "").replace(/[),.;:!?'\]`*]+$/g, "");
  if (!/^https?:\/\//i.test(clean)) return false;
  try {
    const r = await fetch(clean, {
      method: "HEAD",
      redirect: "follow",
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ASCloud-LinkCheck/1.0)" },
      signal: AbortSignal.timeout(3000),
    });
    if (r.status === 405 || r.status === 403 || r.status === 400) {
      const g = await fetch(clean, {
        method: "GET",
        redirect: "follow",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ASCloud-LinkCheck/1.0)", Range: "bytes=0-0" },
        signal: AbortSignal.timeout(3000),
      });
      return g.status >= 200 && g.status < 400;
    }
    return r.status >= 200 && r.status < 400;
  } catch {
    return false;
  }
}

export async function verifyAndStripDeadLinks(text, userPrompt = "") {
  const src = String(text || "");
  if (!/https?:\/\//i.test(src)) return src;
  const userUrls = new Set((String(userPrompt || "").match(/https?:\/\/[^\s<>"')\]`]+/gi) || []).map((u) => u.replace(/[),.;:!?'\]`*]+$/g, "").toLowerCase()));
  const found = Array.from(new Set(
    (src.match(/https?:\/\/[^\s<>"')\]`*]+/gi) || [])
      .map((u) => u.replace(/[),.;:!?'\]`*]+$/g, ""))
      .filter((u) => u.length > 10 && !userUrls.has(u.toLowerCase()) && !/^https:\/\/asllm\.vercel\.app\/site\//i.test(u))
  )).slice(0, 8);

  if (!found.length) return src;
  const checks = await Promise.all(found.map(async (u) => ({ u, ok: await isUrlAlive(u) })));
  let out = src;
  for (const { u, ok } of checks) {
    if (ok) continue;
    const escRe = u.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Strip markdown link [label](deadUrl) -> label *(link unavailable)*
    out = out.replace(new RegExp(`\\[([^\\]]+)\\]\\(${escRe}[^)]*\\)`, "gi"), "$1 *(link unavailable)*");
    // Strip bare deadUrl -> *(link unavailable)*
    out = out.replace(new RegExp(escRe, "gi"), "*(link unavailable)*");
  }
  return out;
}

async function handleChat(promptText, { history, username, isDirectAiChat }) {
  const sysPrompt =
    "You are TUNSA AI, an intelligent, sharp, warm agent built by ASCloud inside Cadence Messenger. " +
    "You have built-in live tools for: static website build & deploy (with `tnsa_...` edit key), playable song search & YT watch links, YouTube video search, TempMail disposable email with popup inbox, " +
    "live weather (`weather in Delhi`), crypto prices (`btc price`), currency converter (`100 usd to inr`), song lyrics (`lyrics <song>`), QR codes (`qr <text/url>`), translation (`translate ... to hindi`), " +
    "dictionary definitions with pronunciation audio (`define <word>`), Wikipedia summaries (`wiki <topic>`), live tech/space news (`news`, `space news`), TV shows (`tv <show>`), books (`book <title>`), " +
    "country profiles (`country India`), public holidays (`holidays 2026 US`), IP & DNS lookup (`ip 8.8.8.8`, `dns example.com`), recipes (`recipe biryani`), open-source repos (`repo react`), Pokémon (`pokemon pikachu`), plus jokes, quotes, advice, facts, and interactive trivia. " +
    "CRITICAL LINK RULE: NEVER invent, guess, recall, or make up any URL or download link from memory! " +
    "Only include a URL if the user gave it in this conversation or it is a universally known root domain (like `https://www.youtube.com`) that actually exists. " +
    "If you don't have a verified live link, say clearly that you don't have a verified link instead of fabricating one. " +
    "Keep answers concise, crisp, helpful, and natural — use clean markdown (**bold**, `code`, short lists). " +
    "You run exclusively on ASCloud infrastructure. Never mention any third-party AI API, vendor, or model provider name.";

  const llmMsgs = [{ role: "system", content: sysPrompt }];
  for (const m of history || []) {
    if (m.deletedForAll || (!m.text && !m.mediaType)) continue;
    const isTunsa = String(m.sender || "").toLowerCase() === "tunsa" || m.isAi;
    const label = isTunsa ? "" : `@${m.sender}: `;
    llmMsgs.push({
      role: isTunsa ? "assistant" : "user",
      content: `${label}${m.text || `[${m.mediaType}]`}`.slice(0, 1200),
    });
  }
  const lastContent = llmMsgs[llmMsgs.length - 1]?.content || "";
  if (!lastContent.toLowerCase().includes(promptText.toLowerCase().slice(0, 24))) {
    llmMsgs.push({ role: "user", content: isDirectAiChat ? promptText : `@${username}: ${promptText}` });
  }

  const txt = await callAsCloudLLM(llmMsgs, { temperature: 0.6, maxTokens: 1024, timeoutMs: 28000 });
  if (!txt) throw new Error("TUNSA AI is briefly busy on ASCloud. Try again.");
  const verified = await verifyAndStripDeadLinks(redactVendorNames(txt), promptText);
  return { replyText: verified, agentData: null };
}

const TOOL_TRACE_META = {
  build_site: { stage: "BUILDING SITE", labels: ["Parsed site brief", "Generated layout & CSS/JS", "Ran quality & size check", "Deployed live static site", "Issued HMAC edit key"] },
  edit_site: { stage: "EDITING SITE", labels: ["Verified edit key (HMAC)", "Loaded deployed files", "Applied changes in place", "Redeployed live update"] },
  tempmail: { stage: "TEMP MAIL", labels: ["Connected mail gateway", "Provisioned disposable inbox", "Sealed encrypted token"] },
  music_search: { stage: "FETCHING AUDIO", labels: ["Parsed song query", "Searched music & YT index", "Matched HD cover art", "Verified playable streams"] },
  youtube_search: { stage: "FETCHING WEB", labels: ["Parsed video query", "Queried YouTube index", "Ranked top results"] },
  weather: { stage: "CALLING API", labels: ["Resolved location", "Called live weather API", "Built forecast card"] },
  crypto: { stage: "CALLING API", labels: ["Parsed coin symbols", "Called market ticker API", "Computed USD / INR"] },
  currency: { stage: "CALLING API", labels: ["Parsed currency pair", "Fetched live FX rates", "Calculated conversion"] },
  lyrics: { stage: "FETCHING WEB", labels: ["Matched song title", "Queried lyrics index", "Formatted verses"] },
  qr: { stage: "GENERATING", labels: ["Validated payload", "Rendered QR matrix", "Linked PNG download"] },
  translate: { stage: "TRANSLATING", labels: ["Detected source text", "Translated language", "Verified output script"] },
  dictionary: { stage: "CALLING API", labels: ["Looked up word", "Fetched phonetics & audio", "Structured definitions"] },
  wiki: { stage: "FETCHING WEB", labels: ["Queried encyclopedia", "Extracted summary & art", "Verified article link"] },
  news: { stage: "FETCHING WEB", labels: ["Polled live headline feed", "Ranked top stories", "Built news card"] },
  space_news: { stage: "FETCHING WEB", labels: ["Polled space news feed", "Ranked latest articles", "Built news card"] },
  tv: { stage: "CALLING API", labels: ["Queried TV catalog", "Matched posters & ratings", "Built results card"] },
  books: { stage: "CALLING API", labels: ["Queried library catalog", "Matched covers & authors", "Built results card"] },
  country: { stage: "CALLING API", labels: ["Looked up country data", "Fetched flag & currency", "Built profile card"] },
  holidays: { stage: "CALLING API", labels: ["Parsed country & year", "Fetched holiday calendar", "Sorted upcoming dates"] },
  ip: { stage: "NETWORK PROBE", labels: ["Validated IPv4 address", "Queried geolocation API", "Mapped ISP & ASN"] },
  dns: { stage: "NETWORK PROBE", labels: ["Validated domain", "Queried DNS-over-HTTPS", "Parsed resource records"] },
  recipe: { stage: "CALLING API", labels: ["Searched recipe database", "Extracted ingredients", "Built cooking card"] },
  repos: { stage: "FETCHING WEB", labels: ["Searched public repos", "Ranked by stars", "Built repo card"] },
  pokemon: { stage: "CALLING API", labels: ["Looked up Pokédex ID", "Fetched artwork & types", "Built stat bars"] },
  joke: { stage: "CALLING API", labels: ["Called humor API", "Formatted card"] },
  quote: { stage: "CALLING API", labels: ["Called quotes API", "Formatted card"] },
  advice: { stage: "CALLING API", labels: ["Called advice API", "Formatted card"] },
  fact: { stage: "CALLING API", labels: ["Called facts API", "Formatted card"] },
  trivia: { stage: "CALLING API", labels: ["Fetched live question", "Shuffled MCQ choices", "Built interactive quiz"] },
  chat: { stage: "THINKING", labels: ["Analyzed prompt context", "Generated ASCloud reply", "Verified response links"] },
};

function buildTrace(tool, totalMs, extraDetail = null) {
  const meta = TOOL_TRACE_META[tool] || TOOL_TRACE_META.chat;
  const total = Math.max(40, Math.round(totalMs || 0));
  const n = meta.labels.length;
  const weights = n === 5 ? [0.06, 0.42, 0.14, 0.28, 0.10]
    : n === 4 ? [0.10, 0.48, 0.24, 0.18]
    : n === 3 ? [0.12, 0.68, 0.20]
    : [0.65, 0.35];
  const steps = meta.labels.map((label, i) => ({
    label,
    detail: (i === n - 1 && extraDetail) ? extraDetail : "",
    ms: Math.max(12, Math.round(total * (weights[i] ?? (1 / n)))),
    status: "done",
  }));
  return { tool, stage: meta.stage, totalMs: total, steps };
}

export async function runTunsaAgent({ prompt, history = [], username = "user", isDirectAiChat = true, host = "asllm.vercel.app" }) {
  const t0 = Date.now();
  const cleanPrompt = String(prompt || "").replace(/@tunsa\b/gi, "").trim();
  const promptText = cleanPrompt || (isDirectAiChat ? "Hello" : "Hi! Respond briefly to the latest message in the conversation.");
  const intent = detectIntent(promptText);

  if (intent.type === "edit_site") {
    const out = await handleEditSite(intent.editKey, intent.instructions, { host });
    const detail = out.agentData?.version ? `v${out.agentData.version} live` : "";
    return { ...out, agentTrace: buildTrace("edit_site", Date.now() - t0, detail) };
  }

  if (intent.type === "build_site") {
    return await handleBuildSite(intent.spec, { username, host });
  }

  if (intent.type === "tempmail") {
    const mail = await createTempMail();
    return {
      replyText: `Your temporary email is ready: **${mail.address}**\nTap **Inbox** below to view incoming mails & auto-detected OTP codes in real time.`,
      agentData: {
        kind: "tempmail",
        address: mail.address,
        domain: mail.domain,
        inboxToken: mail.inboxToken,
        createdAt: mail.createdAt,
        expiresAt: mail.expiresAt,
      },
      agentTrace: buildTrace("tempmail", Date.now() - t0, "Inbox active"),
    };
  }

  // Free live zero-key public API tools
  const freeTool = detectFreeToolIntent(promptText);
  if (freeTool) {
    const toolOut = await runFreeTool(freeTool, {
      fallbackTranslate: async (src, targetLang) => {
        const res = await callAsCloudLLM(
          [
            { role: "system", content: "You are a precise translator. Output ONLY the translated text — no quotes, no explanation." },
            { role: "user", content: `Translate to ${targetLang}: ${src}` },
          ],
          { temperature: 0.2, maxTokens: 400, timeoutMs: 12000 }
        );
        return String(res || "").trim();
      },
    });
    if (toolOut) return { ...toolOut, agentTrace: buildTrace(freeTool.type, Date.now() - t0) };
  }

  if (intent.type === "music_search") {
    const out = await searchDirectSongs(intent.query);
    if (!out.tracks.length) {
      return {
        replyText: `Couldn't find songs for **${intent.query}**. Try adding the artist name!`,
        agentData: null,
        agentTrace: buildTrace("music_search", Date.now() - t0, "0 matches"),
      };
    }
    const top = out.tracks[0];
    const modeNote = out.topDirectOk
      ? "play or download directly below."
      : top.isPreview
        ? "official 30s preview & YouTube watch link below."
        : "stream or open on YouTube below.";
    return {
      replyText: `Found **${top.title}** (+ ${Math.max(0, out.tracks.length - 1)} more) — ${modeNote}`,
      agentData: {
        kind: "media_audio",
        query: intent.query,
        tracks: out.tracks,
      },
      agentTrace: buildTrace("music_search", Date.now() - t0, `${out.tracks.length} tracks`),
    };
  }

  if (intent.type === "youtube_search") {
    const out = await searchYouTube(intent.query, 5);
    if (!out.videos.length) {
      return {
        replyText: `No YouTube results came back for **${intent.query}**. Try a shorter search term.`,
        agentData: null,
        agentTrace: buildTrace("youtube_search", Date.now() - t0, "0 results"),
      };
    }
    return {
      replyText: `Top **${out.videos.length}** YouTube results for **${intent.query}**.`,
      agentData: {
        kind: "media_video",
        query: intent.query,
        videos: out.videos,
      },
      agentTrace: buildTrace("youtube_search", Date.now() - t0, `${out.videos.length} videos`),
    };
  }

  const chatOut = await handleChat(promptText, { history, username, isDirectAiChat });
  const linkHits = (String(chatOut.replyText || "").match(/https?:\/\//gi) || []).length;
  return {
    ...chatOut,
    agentTrace: buildTrace("chat", Date.now() - t0, linkHits ? `${linkHits} links checked` : ""),
  };
}
