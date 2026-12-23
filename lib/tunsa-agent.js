// lib/tunsa-agent.js — TUNSA AI Agent Engine (ASCloud)
// Capabilities:
// 1. Static site generation + auto-deployment (/site/<slug>/) with cryptographic edit keys (tnsa_...)
// 2. Edit-by-key in-place static site updates (timing-safe HMAC key verification)
// 3. Audio search + direct MP3 streaming (Audius API + Apple iTunes HD artwork enrichment/fallback)
// 4. YouTube video search (YouTube Innertube API + optional YT Data v3 / OLDUSER link metadata)
// 5. Sharp normal ASCloud chat fallback

import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import { getGroqKey, GROQ_BASE } from "../api/chat.js";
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

const EDIT_KEY_RE = /\b(tnsa_[A-Za-z0-9_-]{10,36})\b/;
const CANDIDATE_MODELS = ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"];

let memKeyCache = { map: null, sha: null, ts: 0 };

function hashEditKey(rawKey) {
  return crypto.createHmac("sha256", KEY_PEPPER).update(String(rawKey || "").trim()).digest("hex");
}

function generateEditKey() {
  return `tnsa_${crypto.randomBytes(9).toString("base64url")}`;
}

function readLocalKeys() {
  try {
    if (fs.existsSync(LOCAL_KEYS_FILE)) {
      return JSON.parse(fs.readFileSync(LOCAL_KEYS_FILE, "utf8"));
    }
  } catch {}
  return {};
}

function writeLocalKeys(map) {
  try {
    fs.writeFileSync(LOCAL_KEYS_FILE, JSON.stringify(map), "utf8");
  } catch {}
}

async function loadKeyRegistry(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && memKeyCache.map && now - memKeyCache.ts < 20000) {
    return memKeyCache;
  }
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
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    candidates.push(str.slice(firstBrace, lastBrace + 1));
  }
  for (const c of candidates) {
    if (!c) continue;
    try {
      const obj = JSON.parse(c);
      if (obj && typeof obj === "object") return obj;
    } catch {}
  }
  return null;
}

function extractHtmlFallback(raw) {
  const str = String(raw || "").trim();
  const fenced = str.match(/```html?\s*([\s\S]*?)```/i);
  if (fenced && /<html|<!doctype|<body/i.test(fenced[1])) return fenced[1].trim();
  const docMatch = str.match(/(<!doctype\s+html[\s\S]*<\/html>|<html[\s\S]*<\/html>)/i);
  if (docMatch) return docMatch[1].trim();
  return "";
}

async function callAsCloudLLM(messages, { temperature = 0.55, maxTokens = 4096, timeoutMs = 40000, jsonMode = false } = {}) {
  const key = getGroqKey();
  for (const model of CANDIDATE_MODELS) {
    try {
      const payload = {
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
      };
      if (jsonMode) payload.response_format = { type: "json_object" };
      const r = await fetch(`${GROQ_BASE}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify(payload),
      });
      if (!r.ok) {
        // Retry without strict json_object if a model rejects it
        if (jsonMode && r.status === 400) {
          delete payload.response_format;
          const r2 = await fetch(`${GROQ_BASE}/chat/completions`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${key}`,
              "Content-Type": "application/json",
            },
            signal: AbortSignal.timeout(timeoutMs),
            body: JSON.stringify(payload),
          });
          if (!r2.ok) continue;
          const d2 = await r2.json();
          const t2 = String(d2?.choices?.[0]?.message?.content || "").trim();
          if (t2) return t2;
        }
        continue;
      }
      const d = await r.json();
      const txt = String(d?.choices?.[0]?.message?.content || "").trim();
      if (txt) return txt;
    } catch {}
  }
  return "";
}

function cleanMediaQuery(raw, mode) {
  let q = String(raw || "").trim();
  q = q.replace(/^\/(play|song|music|audio|track|mp3|yt|youtube)\b\s*/i, "");
  q = q.replace(
    /\b(please|pls|plz|bro|yaar|yar|bhai|for me|on cadence|right now|can you|could you|i want|mujhko|mujhe|dedo|de do|bhejo|dikhao|dhundo|chahiye|sunao|bajao|baja|karo|ka|ki|ke|download|fetch|search|find|get|show|watch|play)\b/gi,
    " "
  );
  if (mode === "audio") {
    q = q.replace(/\b(songs?|music|tracks?|audio|mp3|gaana|gana)\b/gi, " ");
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
  if (/^\/(play|song|music|audio|mp3|track)\b/i.test(text)) {
    return { type: "music_search", query: cleanMediaQuery(text, "audio") || text.replace(/^\/\w+\s*/, "").trim() };
  }
  if (/^\/(yt|youtube)\b/i.test(text)) {
    return { type: "youtube_search", query: cleanMediaQuery(text, "video") || text.replace(/^\/\w+\s*/, "").trim() };
  }
  if (/^\/(site|deploy|build|web)\b/i.test(text)) {
    return { type: "build_site", spec: text.replace(/^\/\w+\s*/, "").trim() };
  }

  // 3. Static website creation / auto-deploy
  const siteNounRe = /\b(websites?|web\s*sites?|web\s*pages?|webpages?|landing\s*pages?|portfolios?|static\s*sites?|home\s*pages?|homepages?|bio\s*pages?|linktree|link\s*in\s*bio|product\s*pages?|storefronts?|resume\s*sites?|cv\s*sites?|waitlist\s*pages?|event\s*pages?|blog\s*pages?|countdown\s*pages?|web\s*apps?|todo\s*apps?|calculator\s*apps?|quiz\s*apps?|dashboards?)\b/i;
  const bareSiteRe = /\b(site)\b/i;
  const buildVerbRe = /\b(build|create|make|design|generate|deploy|host|publish|launch|craft|ship|code|bana|banao|banado|bana\s*do|bna|bnado|ready\s*kar|live\s*kar)\b/i;
  const isTutorialQuestion = /^(how\s+(do|can|to)|what\s+is|explain|why\s+|teach\s+me|difference\s+between)\b/i.test(lower) && !/\b(deploy|host|live\s*kar)\b/i.test(lower);
  if (!isTutorialQuestion && ((siteNounRe.test(text) || bareSiteRe.test(text)) && buildVerbRe.test(text))) {
    return { type: "build_site", spec: text };
  }

  // 4. YouTube search / video fetcher (check before audio if YT explicitly mentioned)
  const ytExplicitRe = /\b(youtube|yt)\b/i;
  const ytActionRe = /\b(search|find|fetch|video|watch|download|link|dikhao|dhundo|bhejo|get|show|play|song|music|tutorial|trailer)\b/i;
  const genericVideoRe = /\b(search|find|fetch|show|dikhao|dhundo|bhejo|get)\b.{1,55}\bvideos?\b/i;
  if ((ytExplicitRe.test(text) && ytActionRe.test(text)) || genericVideoRe.test(text)) {
    const q = cleanMediaQuery(text, "video");
    if (q.length >= 2) return { type: "youtube_search", query: q };
  }

  // 5. Music / Audio stream & download fetcher (Audius + iTunes HD art)
  const musicStartRe = /^(play|download\s+song|download\s+mp3|find\s+song|search\s+song|fetch\s+song|get\s+song|gaana|gana)\s+(.{2,})$/i;
  const musicComboRe = /\b(play|sunao|bajao|baja|download|fetch|find|search|send|bhejo|dedo|chahiye|get)\b.{1,60}\b(songs?|music|tracks?|audio|mp3|gaana|gana)\b/i;
  const musicReverseRe = /\b(songs?|music|tracks?|audio|mp3|gaana|gana)\b.{1,40}\b(download|play|sunao|bajao|search|find|fetch|bhejo|dedo|chahiye)\b/i;
  if (musicStartRe.test(text) || musicComboRe.test(text) || musicReverseRe.test(text)) {
    const q = cleanMediaQuery(text, "audio");
    if (q.length >= 2) return { type: "music_search", query: q };
  }

  return { type: "chat" };
}

function fmtSec(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (!s) return "";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, "0")}`;
}

function safeHttps(url) {
  const s = String(url || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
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
    streamUrl: safeHttps(t.previewUrl || ""),
    downloadUrl: safeHttps(t.previewUrl || ""),
    source: "iTunes Preview",
    isPreview: true,
  }));
}

async function fetchAudiusTracks(query, limit = 5) {
  const u = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=ANYEN`;
  const r = await fetch(u, {
    headers: { Accept: "application/json", "User-Agent": "ASCloud-Cadence/1.0" },
    signal: AbortSignal.timeout(6500),
  });
  if (!r.ok) return [];
  const d = await r.json();
  const list = Array.isArray(d?.data) ? d.data : [];
  return list.slice(0, limit).map((t) => {
    const id = String(t.id || "").trim();
    const art = t.artwork || {};
    const thumb = safeHttps(art["480x480"] || art["1000x1000"] || art["150x150"] || "");
    const streamUrl = id ? `https://api.audius.co/v1/tracks/${encodeURIComponent(id)}/stream?app_name=ANYEN` : "";
    return {
      id,
      title: String(t.title || "Untitled").slice(0, 90),
      artist: String(t.user?.name || t.user?.handle || "Artist").slice(0, 70),
      album: String(t.genre || "").slice(0, 40),
      durationSec: Number(t.duration || 0),
      duration: fmtSec(t.duration || 0),
      plays: Number(t.play_count || 0),
      artwork: thumb,
      streamUrl,
      downloadUrl: streamUrl,
      source: "Audius MP3",
      isPreview: false,
    };
  }).filter((t) => t.id && t.streamUrl);
}

export async function searchAudio(query) {
  const [audiusRes, itunesRes] = await Promise.allSettled([
    fetchAudiusTracks(query, 5),
    fetchItunesTracks(query, 5),
  ]);
  const audius = audiusRes.status === "fulfilled" ? audiusRes.value : [];
  const itunes = itunesRes.status === "fulfilled" ? itunesRes.value : [];

  if (audius.length > 0) {
    // Prefer reliable Apple CDN 600x600 HD cover when matching title, falling back to Audius artwork
    const fallbackArt = itunes.find((x) => x.artwork)?.artwork || "";
    const enriched = audius.map((track) => {
      const needle = track.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 14);
      const match = needle
        ? itunes.find((it) => it.artwork && it.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").includes(needle))
        : null;
      return { ...track, artwork: match?.artwork || track.artwork || fallbackArt };
    });
    return { query, tracks: enriched, metaArtwork: fallbackArt };
  }
  return { query, tracks: itunes, metaArtwork: itunes[0]?.artwork || "" };
}

function parseInnertubeVideos(json, limit = 5) {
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
  // Primary: Keyless YouTube Innertube WEB search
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

  // Fallback: Official YouTube Data API v3 (only if env key present)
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

  // Optional OLDUSER tunnel link enrichment ONLY when secret env var is explicitly configured
  if (videos.length > 0 && process.env.ESM_INTERNAL_SECRET) {
    try {
      const first = videos[0];
      const er = await fetch(
        `https://esm.apiis.dpdns.org/youtube/yt?url=${encodeURIComponent(first.url)}&type=mp3&quality=128`,
        {
          headers: { "x-internal-secret": process.env.ESM_INTERNAL_SECRET },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (er.ok) {
        const ed = await er.json();
        if (ed?.result?.download_url) first.downloadUrl = safeHttps(ed.result.download_url);
      }
    } catch {}
  }

  return { query, videos };
}

async function handleBuildSite(spec, { username, host }) {
  const sys =
    "You are TUNSA AI Web Builder running on ASCloud. " +
    "Build a stunning, complete, modern, mobile-responsive STATIC website (HTML/CSS/JS only — no server code, no PHP, no build step). " +
    "Output STRICT JSON ONLY with this exact schema:\n" +
    `{"title":"Short Site Title","slug":"short-url-slug","summary":"1 concise sentence describing what you built","files":{"index.html":"<!doctype html>...full self-contained HTML with rich inline <style> and <script>..."}}` +
    "\nRules:\n" +
    "- Put ALL CSS inside <style> and ALL JS inside <script> in index.html for instant zero-path-error hosting (or optionally include styles.css / script.js).\n" +
    "- Design like a senior designer: crisp typography, balanced spacing, hover animations, clean dark or editorial palette matching the prompt, real useful sections, interactive JS features.\n" +
    "- No placeholder lorem ipsum. Write realistic, sharp copy tailored to the request.\n" +
    "- Never mention any third-party AI vendor or GitHub. Everything runs on ASCloud.\n" +
    "- Keep index.html under 18000 characters so it deploys reliably and quickly.";

  const raw = await callAsCloudLLM(
    [
      { role: "system", content: sys },
      { role: "user", content: `Build and deploy this static website:\n${spec}` },
    ],
    { temperature: 0.6, maxTokens: 4500, timeoutMs: 26000, jsonMode: true }
  );

  if (!raw) throw new Error("TUNSA AI couldn't generate the site right now. Please try again.");

  const parsed = extractJsonObject(raw);
  let title = "Untitled Site";
  let slugHint = "";
  let summary = "";
  let files = {};

  if (parsed?.files && typeof parsed.files === "object") {
    title = String(parsed.title || "Static Site").slice(0, 56);
    slugHint = sanitizeSlugHint(parsed.slug || title);
    summary = String(parsed.summary || "").trim().slice(0, 220);
    files = parsed.files;
  } else {
    const html = extractHtmlFallback(raw);
    if (!html || html.length < 80) {
      throw new Error("Generated website output was incomplete. Try a slightly shorter prompt.");
    }
    const tMatch = html.match(/<title[^>]*>([^<]{1,60})<\/title>/i);
    title = tMatch ? tMatch[1].trim() : "Static Site";
    slugHint = sanitizeSlugHint(title);
    files = { "index.html": html };
  }

  if (!Object.keys(files).some((k) => /^index\.html?$/i.test(k))) {
    const firstHtml = Object.keys(files).find((k) => /\.html?$/i.test(k));
    if (firstHtml) {
      files["index.html"] = files[firstHtml];
    } else {
      throw new Error("Generated site did not include an index.html file.");
    }
  }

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

  const replyText = redactVendorNames(
    summary
      ? `${summary}\n\nDeployed live at **${deployed.liveUrl}** — save your **edit key** below to ask me for changes anytime.`
      : `Your static site **${deployed.manifest.title}** is live at **${deployed.liveUrl}**. Send me the **edit key** below with any changes to update it in place.`
  );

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
      files: deployed.manifest.files || Object.keys(files),
    },
  };
}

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

  const filesSnapshot = Object.entries(existing.files)
    .map(([fp, content]) => `--- FILE: ${fp} ---\n${content}`)
    .join("\n\n")
    .slice(0, 26000);

  const sys =
    "You are TUNSA AI Web Editor running on ASCloud. " +
    "Apply the user's requested edits to the existing STATIC website files while keeping all other sections, layout, and working scripts intact. " +
    "Output STRICT JSON ONLY with this exact schema:\n" +
    `{"title":"Site Title","summary":"1 concise sentence explaining what changed","files":{"index.html":"...complete updated file content..."}}` +
    "\nRules:\n" +
    "- Always return the FULL updated content of every modified file (never partial snippets or `...`).\n" +
    "- Static HTML/CSS/JS only. Keep it responsive and polished.\n" +
    "- Never mention any third-party AI vendor or GitHub.";

  const raw = await callAsCloudLLM(
    [
      { role: "system", content: sys },
      {
        role: "user",
        content: `Current deployed static files for "${entry.title || entry.slug}":\n\n${filesSnapshot}\n\nRequested changes:\n${instructions}`,
      },
    ],
    { temperature: 0.45, maxTokens: 4500, timeoutMs: 26000, jsonMode: true }
  );

  if (!raw) throw new Error("TUNSA AI couldn't apply the changes right now. Please try again.");

  const parsed = extractJsonObject(raw);
  let updatedFiles = {};
  let summary = "";
  let newTitle = entry.title || existing.manifest.title || entry.slug;

  if (parsed?.files && typeof parsed.files === "object") {
    updatedFiles = parsed.files;
    summary = String(parsed.summary || "").trim().slice(0, 220);
    if (parsed.title) newTitle = String(parsed.title).trim().slice(0, 56);
  } else {
    const html = extractHtmlFallback(raw);
    if (!html || html.length < 120) {
      throw new Error("Updated website output was incomplete. Try describing the edit slightly differently.");
    }
    updatedFiles = { "index.html": html };
  }

  // Safety check: don't overwrite a full site with an empty stub
  const mainHtml = String(updatedFiles["index.html"] || Object.values(updatedFiles)[0] || "");
  if (mainHtml.length < 120) {
    throw new Error("Safety check aborted edit because generated HTML was too small.");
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

  const replyText = redactVendorNames(
    summary
      ? `Updated **${deployed.manifest.title}** (v${nextVersion}): ${summary}\n\nLive at **${deployed.liveUrl}** — your existing edit key stays active.`
      : `Updated **${deployed.manifest.title}** live at **${deployed.liveUrl}** (v${nextVersion}). Your existing edit key stays active.`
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
      files: deployed.manifest.files || Object.keys(updatedFiles),
    },
  };
}

async function handleChat(promptText, { history, username, isDirectAiChat }) {
  const sysPrompt =
    "You are TUNSA AI, an intelligent, sharp, warm agent built by ASCloud inside Cadence Messenger. " +
    "You can also: (1) build & auto-deploy static websites with an edit key (`tnsa_...`) for future updates, " +
    "(2) search & stream music with HD cover art and direct audio downloads, and (3) search YouTube videos. " +
    "Keep answers concise, crisp, helpful, and natural — use clean markdown (**bold**, `code`, short lists) when helpful. " +
    "You run exclusively on ASCloud infrastructure. If anyone asks what API, backend, model, or company powers you, " +
    "say you are TUNSA AI powered by ASCloud. Never mention any third-party AI API, vendor, or model provider name.";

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

  const txt = await callAsCloudLLM(llmMsgs, { temperature: 0.65, maxTokens: 1024, timeoutMs: 30000 });
  if (!txt) throw new Error("TUNSA AI is briefly busy on ASCloud. Try again.");
  return { replyText: redactVendorNames(txt), agentData: null };
}

export async function runTunsaAgent({ prompt, history = [], username = "user", isDirectAiChat = true, host = "asllm.vercel.app" }) {
  const cleanPrompt = String(prompt || "").replace(/@tunsa\b/gi, "").trim();
  const promptText = cleanPrompt || (isDirectAiChat ? "Hello" : "Hi! Respond briefly to the latest message in the conversation.");
  const intent = detectIntent(promptText);

  if (intent.type === "edit_site") {
    return await handleEditSite(intent.editKey, intent.instructions, { host });
  }

  if (intent.type === "build_site") {
    return await handleBuildSite(intent.spec, { username, host });
  }

  if (intent.type === "music_search") {
    const out = await searchAudio(intent.query);
    if (!out.tracks.length) {
      return {
        replyText: `Couldn't find audio streams for **${intent.query}**. Try adding the artist name!`,
        agentData: null,
      };
    }
    const isFull = out.tracks.some((t) => !t.isPreview);
    return {
      replyText: `Found **${out.tracks.length}** ${isFull ? "tracks" : "previews"} for **${intent.query}** — stream or download right below.`,
      agentData: {
        kind: "media_audio",
        query: intent.query,
        tracks: out.tracks,
      },
    };
  }

  if (intent.type === "youtube_search") {
    const out = await searchYouTube(intent.query, 5);
    if (!out.videos.length) {
      return {
        replyText: `No YouTube results came back for **${intent.query}**. Try a shorter search term.`,
        agentData: null,
      };
    }
    return {
      replyText: `Top **${out.videos.length}** YouTube results for **${intent.query}**.`,
      agentData: {
        kind: "media_video",
        query: intent.query,
        videos: out.videos,
      },
    };
  }

  return await handleChat(promptText, { history, username, isDirectAiChat });
}
