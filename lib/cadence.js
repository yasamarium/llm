// lib/cadence.js — Cadence Messenger Edge Bridge (Relay Discovery, Signed Tickets, Groups, Statuses, Media Proxy)
import crypto from "crypto";
import fs from "fs";
import path from "path";
import os from "os";
import {
  runTunsaAgent,
  resolveYouTubeAudio,
  createTempMail,
  listTempMailInbox,
  readTempMailMessage,
  runSitePlan,
  runSiteCss,
  runSiteHtml,
  runSiteJs,
  runSiteQaAudit,
  deployBuiltSite,
} from "./tunsa-agent.js";

const CADENCE_OWNER = process.env.CADENCE_OWNER || "notrequiredna";
const CADENCE_RELAY_REPO = process.env.CADENCE_RELAY_REPO || "cadence-relay";
const CADENCE_MEDIA_REPO = process.env.CADENCE_MEDIA_REPO || "cadence-media";
const CADENCE_GH_PAT = process.env.CADENCE_GH_PAT || "";
const CADENCE_RELAY_SECRET = process.env.CADENCE_RELAY_SECRET || process.env.RELAY_SECRET || "cadence-dev-secret";

const STORE_DIR = path.join(os.tmpdir(), "cadence_edge_store");
const GROUPS_FILE = path.join(STORE_DIR, "groups.json");
const STATUSES_FILE = path.join(STORE_DIR, "statuses.json");
const PREFS_FILE = path.join(STORE_DIR, "prefs.json");
const META_FILE = path.join(STORE_DIR, "msg_meta.json");

try { fs.mkdirSync(STORE_DIR, { recursive: true }); } catch {}

function readJsonFile(file, fallback) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {}
  return fallback;
}
function writeJsonFile(file, data) {
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data), "utf8");
  } catch {}
}

let relayCache = { url: null, checkedAt: 0 };

export function setCadenceRelayUrl(url, sig = null) {
  const clean = String(url || "").trim().replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(clean) && !/^https:\/\/[a-z0-9.-]+$/i.test(clean)) {
    return { ok: false, error: "Invalid relay endpoint" };
  }
  if (process.env.CADENCE_RELAY_SECRET) {
    const expected = crypto.createHmac("sha256", CADENCE_RELAY_SECRET).update(clean).digest("hex");
    if (!sig || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return { ok: false, error: "Invalid signature" };
    }
  }
  relayCache = { url: clean, checkedAt: Date.now() };
  return { ok: true, url: clean };
}

export async function getCadenceRelayUrl(forceFresh = false) {
  const now = Date.now();
  if (!forceFresh && relayCache.url && now - relayCache.checkedAt < 45000) {
    return relayCache.url;
  }
  if (process.env.CADENCE_RELAY_URL) {
    const envUrl = process.env.CADENCE_RELAY_URL.trim().replace(/\/+$/, "");
    relayCache = { url: envUrl, checkedAt: now };
    return envUrl;
  }

  // Try GitHub Contents API first (works for private or public repos when CADENCE_GH_PAT is set)
  if (CADENCE_GH_PAT) {
    try {
      const r = await fetch(
        `https://api.github.com/repos/${CADENCE_OWNER}/${CADENCE_RELAY_REPO}/contents/endpoint.txt?t=${now}`,
        {
          headers: {
            Authorization: `Bearer ${CADENCE_GH_PAT}`,
            Accept: "application/vnd.github+json",
            "User-Agent": "Cadence-Edge/1.0",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(2500),
        }
      );
      if (r.ok) {
        const d = await r.json();
        const url = Buffer.from(d.content || "", "base64").toString("utf8").trim().replace(/\/+$/, "");
        if (/^https:\/\//.test(url)) {
          relayCache = { url, checkedAt: now };
          return url;
        }
      }
    } catch {}
  }

  // Try raw endpoint if repo is public
  try {
    const r = await fetch(
      `https://raw.githubusercontent.com/${CADENCE_OWNER}/${CADENCE_RELAY_REPO}/main/endpoint.txt?t=${now}`,
      { cache: "no-store", signal: AbortSignal.timeout(2000) }
    );
    if (r.ok) {
      const url = (await r.text()).trim().replace(/\/+$/, "");
      if (/^https:\/\//.test(url)) {
        relayCache = { url, checkedAt: now };
        return url;
      }
    }
  } catch {}

  return relayCache.url || null;
}

export function signCadenceTicket(payload) {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", CADENCE_RELAY_SECRET).update(b64).digest("hex");
  return `${b64}.${sig}`;
}

export function toWsUrl(httpUrl) {
  if (!httpUrl) return null;
  return httpUrl.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:") + "/ws";
}

function cleanUser(raw) {
  return String(raw || "").toLowerCase().replace(/^@+/, "").trim();
}

function sanitizeFile(raw) {
  return String(raw || "file.bin").trim().replace(/[^a-zA-Z0-9._-]/g, "-").replace(/-+/g, "-").slice(0, 90) || "file.bin";
}

async function relayFetch(pathName, opts = {}, timeoutMs = 3500) {
  const base = await getCadenceRelayUrl();
  if (!base) return null;
  try {
    const r = await fetch(`${base}${pathName}`, {
      ...opts,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

function loadGroupsLocal() {
  const g = readJsonFile(GROUPS_FILE, {});
  if (!g.room_general) {
    g.room_general = {
      id: "room_general",
      type: "channel",
      name: "Global Lounge",
      description: "Official public room",
      avatar: null,
      owner: "as",
      verified: true,
      admins: ["as"],
      members: [],
      inviteCode: "global",
      isPublic: true,
      pinnedMessageIds: [],
      createdAt: 1710000000000,
    };
  }
  return g;
}

function saveGroupsLocal(g) {
  writeJsonFile(GROUPS_FILE, g);
}

function loadStatusesLocal() {
  const now = Date.now();
  const list = readJsonFile(STATUSES_FILE, []);
  return Array.isArray(list) ? list.filter((s) => (s.expiresAt || 0) > now) : [];
}

function saveStatusesLocal(list) {
  writeJsonFile(STATUSES_FILE, list);
}

function loadPrefsLocal() {
  return readJsonFile(PREFS_FILE, {});
}

function savePrefsLocal(p) {
  writeJsonFile(PREFS_FILE, p);
}

function loadMetaLocal() {
  return readJsonFile(META_FILE, {}); // chatId -> { [msgId]: { reactions, editedAt, text, deletedForAll, deletedFor, pinned, poll } }
}

function saveMetaLocal(m) {
  writeJsonFile(META_FILE, m);
}

export async function handleCadenceAction(req, res, action, ctx) {
  const { url, verifySessionToken, token, loadUsers, saveUsers, loadChatMessages, persistChatNow, uploadBufferToRelease } = ctx;
  const sessionUser = verifySessionToken(token);
  const body = req.body && typeof req.body === "object" ? req.body : {};

  // 1. Live Relay Config (zero internal repo/token exposure!)
  if (action === "cadence_config") {
    const relayUrl = await getCadenceRelayUrl(url.searchParams.get("fresh") === "1");
    let relayOnline = false;
    if (relayUrl) {
      const h = await relayFetch("/health", {}, 2200);
      relayOnline = Boolean(h?.ok);
    }
    return res.status(200).json({
      status: "ok",
      app: "Cadence Messenger",
      relayOnline,
      relayUrl: relayOnline ? relayUrl : null,
      wsUrl: relayOnline ? toWsUrl(relayUrl) : null,
      features: {
        ws: relayOnline,
        resumableMedia: relayOnline,
        maxUploadBytes: relayOnline ? 10 * 1024 * 1024 * 1024 : 4 * 1024 * 1024,
        groups: true,
        statuses: true,
        polls: true,
        reactions: true,
        voiceNotes: true,
      },
    });
  }

  // 2. Signed Endpoint Registration from 5h Workflow
  if (action === "set_cadence_relay" && req.method === "POST") {
    const out = setCadenceRelayUrl(body.url, body.sig);
    return res.status(out.ok ? 200 : 403).json(out);
  }

  // 3. AS Drive-Grade Media Upload Ticket (Browser -> Cadence Relay -> Media Release Bucket)
  if (action === "media_ticket" && (req.method === "POST" || req.method === "GET")) {
    const uname = sessionUser || cleanUser(body.username);
    if (!uname) return res.status(401).json({ error: "Sign in required." });

    const totalSize = Number(body.totalSize || 0);
    const filename = sanitizeFile(body.filename || "media.bin");
    const contentType = String(body.contentType || "application/octet-stream");
    const relayUrl = await getCadenceRelayUrl(req.query?.fresh === "1" || body.fresh === true);

    if (relayUrl) {
      const health = await relayFetch("/health", {}, 2200);
      if (health?.ok && !health.draining) {
        const proto = req.headers?.["x-forwarded-proto"] || "https";
        const host = req.headers?.host || "asllm.vercel.app";
        const ticket = signCadenceTicket({
          purpose: "media",
          username: uname,
          filename,
          contentType,
          totalSize,
          origin: `${proto}://${host}`,
          exp: Date.now() + 2 * 60 * 60 * 1000,
        });
        const chunkSize = totalSize > 120 * 1024 * 1024 ? 12 * 1024 * 1024 : totalSize > 25 * 1024 * 1024 ? 8 * 1024 * 1024 : 4 * 1024 * 1024;
        const concurrency = totalSize > 25 * 1024 * 1024 ? 6 : 4;
        return res.status(200).json({
          success: true,
          relayAvailable: true,
          uploadUrl: relayUrl,
          ticket,
          chunkSize,
          concurrency,
        });
      }
    }
    return res.status(200).json({ success: true, relayAvailable: false });
  }

  // 4. Clean Media Proxy (/m/:file -> never reveals backend storage URLs!)
  if (action === "media_serve" && (req.method === "GET" || req.method === "HEAD")) {
    const file = sanitizeFile(url.searchParams.get("file") || req.query?.file || "");
    const bucket = String(url.searchParams.get("b") || "media");
    const safeTag = /^media(-c\d+)?$/.test(bucket) ? bucket : "media";
    const reqRange = req.headers?.range ? String(req.headers.range) : null;

    // Prefer dedicated Cadence Media repo if accessible, else relay proxy
    const targetUrl = `https://github.com/${CADENCE_OWNER}/${CADENCE_MEDIA_REPO}/releases/download/${encodeURIComponent(safeTag)}/${encodeURIComponent(file)}`;
    const hdrs = { "User-Agent": "Cadence-Edge/1.0" };
    if (reqRange && req.method === "GET") hdrs.Range = reqRange;

    try {
      let r = await fetch(targetUrl, { headers: hdrs, redirect: "follow", signal: AbortSignal.timeout(40000) });
      if (!r.ok && r.status !== 206) {
        const relayUrl = await getCadenceRelayUrl();
        if (relayUrl) {
          r = await fetch(`${relayUrl}/media/${encodeURIComponent(file)}?b=${encodeURIComponent(safeTag)}`, {
            headers: hdrs,
            signal: AbortSignal.timeout(40000),
          });
        }
      }
      if (r.ok || r.status === 206) {
        res.setHeader("Content-Type", r.headers.get("content-type") || "application/octet-stream");
        res.setHeader("Content-Disposition", `inline; filename="${file}"`);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (r.headers.get("content-length")) res.setHeader("Content-Length", r.headers.get("content-length"));
        if (r.headers.get("content-range")) res.setHeader("Content-Range", r.headers.get("content-range"));
        res.status(r.status);
        if (req.method === "HEAD" || !r.body) return res.end();
        const reader = r.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value?.length && !res.write(Buffer.from(value))) {
            await new Promise((ok) => res.once("drain", ok));
          }
        }
        return res.end();
      }
    } catch {}
    return res.status(404).json({ error: "Media unavailable." });
  }

  // 5. Fallback Direct Small Media Upload (when relay tunnel is offline)
  if (action === "media_upload_direct" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    if (!uname) return res.status(401).json({ error: "Sign in required." });
    const { dataUrl, filename = "file.bin", contentType = "application/octet-stream" } = body;
    if (!dataUrl || typeof dataUrl !== "string") return res.status(400).json({ error: "Missing file data." });
    const b64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
    const buf = Buffer.from(b64, "base64");
    if (buf.length > 6 * 1024 * 1024) {
      return res.status(413).json({ error: "Relay offline — max direct upload is 6 MB." });
    }

    // Try relay direct upload first (lands on cadence-media!)
    const relayUrl = await getCadenceRelayUrl();
    if (relayUrl) {
      try {
        const ticket = signCadenceTicket({
          purpose: "media",
          username: uname,
          filename: sanitizeFile(filename),
          contentType,
          totalSize: buf.length,
          exp: Date.now() + 10 * 60 * 1000,
        });
        const rr = await fetch(`${relayUrl}/upload/direct?name=${encodeURIComponent(sanitizeFile(filename))}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${ticket}`, "Content-Type": contentType },
          body: buf,
          signal: AbortSignal.timeout(25000),
        });
        if (rr.ok) {
          const rd = await rr.json();
          if (rd.mediaUrl) return res.status(200).json({ status: "ok", ...rd });
        }
      } catch {}
    }

    // Graceful fallback via existing edge upload helper if provided
    if (uploadBufferToRelease) {
      try {
        const extName = `${cleanUser(uname)}_${Date.now()}_${sanitizeFile(filename)}`;
        const up = await uploadBufferToRelease(buf, extName, contentType);
        return res.status(200).json({
          status: "ok",
          filename: up.filename,
          size: buf.length,
          mime: contentType,
          mediaUrl: up.proxyUrl || up.shortUrl || up.directUrl,
        });
      } catch {}
    }

    // Last-resort inline data URL for small PFPs/voice notes (< 1.5 MB)
    if (buf.length <= 1.5 * 1024 * 1024) {
      return res.status(200).json({
        status: "ok",
        filename: sanitizeFile(filename),
        size: buf.length,
        mime: contentType,
        mediaUrl: dataUrl,
        inline: true,
      });
    }
    return res.status(503).json({ error: "Media edge currently restarting. Retry in a moment." });
  }

  // 6. Extended Profile / Live Status Mode / Presence
  if (action === "get_presence") {
    const usersParam = url.searchParams.get("users") || "";
    const remote = await relayFetch(`/api/presence?users=${encodeURIComponent(usersParam)}`);
    if (remote?.presence) return res.status(200).json(remote);
    const users = await loadUsers();
    const out = {};
    const wanted = usersParam ? usersParam.split(",").map(cleanUser).filter(Boolean) : users.map((u) => cleanUser(u.username));
    const now = Date.now();
    for (const un of wanted) {
      const u = users.find((x) => cleanUser(x.username) === un);
      const online = Boolean(u && now - (u.lastSeen || 0) < 90000 && u.statusMode !== "invisible");
      out[un] = {
        username: un,
        online,
        statusMode: online ? (u?.statusMode || "online") : "offline",
        statusText: u?.statusText || "",
        statusEmoji: u?.statusEmoji || "",
        lastSeen: u?.lastSeen || now,
      };
    }
    return res.status(200).json({ status: "ok", presence: out });
  }

  if (action === "heartbeat" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    if (uname) {
      const users = await loadUsers();
      const me = users.find((u) => cleanUser(u.username) === uname);
      if (me) {
        me.lastSeen = Date.now();
        if (body.statusMode) me.statusMode = String(body.statusMode);
      }
    }
    return res.status(200).json({ status: "ok", ts: Date.now() });
  }

  // 7. Groups & Channels
  // Try remote first, then persistent GitHub DB fallback (survives Vercel cold starts!)
  const extractCode = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = s.match(/[?&]join=([A-Za-z0-9_-]+)/);
    return m ? m[1] : s;
  };
  const decorateGroup = (g) => {
    if (!g) return g;
    const ownerLower = cleanUser(g.owner);
    return { ...g, verified: Boolean(g.verified || ownerLower === "as") };
  };
  const loadGroupsPersistent = async () => {
    const local = loadGroupsLocal();
    if (ctx.loadCadenceGroups) {
      try {
        const db = await ctx.loadCadenceGroups();
        if (db && typeof db === "object") {
          for (const [k, v] of Object.entries(db)) {
            if (!local[k] || (v.updatedAt || 0) >= (local[k].updatedAt || 0)) local[k] = v;
          }
          saveGroupsLocal(local);
        }
      } catch {}
    }
    return local;
  };
  const saveGroupsPersistent = async (gMap) => {
    saveGroupsLocal(gMap);
    if (ctx.saveCadenceGroups) {
      await ctx.saveCadenceGroups(gMap).catch(() => {});
    }
  };

  if (action === "get_groups") {
    const viewer = cleanUser(url.searchParams.get("username") || sessionUser);
    const remote = await relayFetch(`/api/groups?username=${encodeURIComponent(viewer)}`);
    const merged = await loadGroupsPersistent();
    if (Array.isArray(remote?.groups)) {
      for (const g of remote.groups) merged[g.id] = g;
    }
    const list = Object.values(merged)
      .filter((g) => g.isPublic || !viewer || g.owner === viewer || (g.members || []).includes(viewer) || (g.admins || []).includes(viewer))
      .map(decorateGroup);
    return res.status(200).json({ status: "ok", groups: list });
  }

  if (action === "create_group" && req.method === "POST") {
    const owner = sessionUser || cleanUser(body.owner);
    const name = String(body.name || "").trim().slice(0, 64);
    if (!owner || !name) return res.status(400).json({ error: "Group name required." });
    const members = Array.from(new Set([owner, ...(body.members || []).map(cleanUser).filter(Boolean)]));
    const isOwnerVerified = owner === "as";
    const remote = await relayFetch("/api/groups/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ owner, name, description: body.description, avatar: body.avatar, type: body.type, isPublic: body.isPublic, verified: isOwnerVerified, members }),
    });
    const group = decorateGroup(remote?.group || {
      id: `grp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
      type: body.type === "channel" ? "channel" : "group",
      name,
      description: String(body.description || "").trim().slice(0, 240),
      avatar: body.avatar || null,
      owner,
      verified: isOwnerVerified,
      admins: [owner],
      members,
      inviteCode: crypto.randomBytes(5).toString("base64url").replace(/[^a-zA-Z0-9]/g, "").slice(0, 8),
      isPublic: Boolean(body.isPublic),
      pinnedMessageIds: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const local = await loadGroupsPersistent();
    local[group.id] = group;
    await saveGroupsPersistent(local);
    return res.status(200).json({ status: "ok", group });
  }

  if (action === "update_group" && req.method === "POST") {
    const actor = sessionUser || cleanUser(body.username);
    const local = await loadGroupsPersistent();
    const g = local[body.groupId];
    const remote = await relayFetch("/api/groups/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, username: actor }),
    });
    if (remote?.group) {
      const dg = decorateGroup(remote.group);
      local[dg.id] = dg;
      await saveGroupsPersistent(local);
      return res.status(200).json({ status: "ok", group: dg });
    }
    if (!g) return res.status(404).json({ error: "Group not found." });
    if (actor !== g.owner && !(g.admins || []).includes(actor) && actor !== "as") return res.status(403).json({ error: "Admin only." });
    if (body.name !== undefined) g.name = String(body.name).trim().slice(0, 64) || g.name;
    if (body.description !== undefined) g.description = String(body.description).trim().slice(0, 240);
    if (body.avatar !== undefined) g.avatar = body.avatar || null;
    if (body.isPublic !== undefined) g.isPublic = Boolean(body.isPublic);
    g.updatedAt = Date.now();
    await saveGroupsPersistent(local);
    return res.status(200).json({ status: "ok", group: decorateGroup(g) });
  }

  if (action === "group_member" && req.method === "POST") {
    const actor = sessionUser || cleanUser(body.actor);
    const target = cleanUser(body.target);
    const local = await loadGroupsPersistent();
    const g = local[body.groupId];
    const remote = await relayFetch("/api/groups/member", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, actor, target }),
    });
    if (remote?.group) {
      const dg = decorateGroup(remote.group);
      local[dg.id] = dg;
      await saveGroupsPersistent(local);
      return res.status(200).json({ status: "ok", group: dg });
    }
    if (!g) return res.status(404).json({ error: "Group not found." });
    if (actor !== g.owner && !(g.admins || []).includes(actor) && actor !== "as") return res.status(403).json({ error: "Admin only." });
    if (body.op === "add" && target) g.members = Array.from(new Set([...(g.members || []), target]));
    else if (body.op === "remove" && target && target !== g.owner) {
      g.members = (g.members || []).filter((m) => m !== target);
      g.admins = (g.admins || []).filter((m) => m !== target);
    } else if (body.op === "role" && target && target !== g.owner) {
      if (body.role === "admin") g.admins = Array.from(new Set([...(g.admins || []), target]));
      else g.admins = (g.admins || []).filter((m) => m !== target);
    }
    g.updatedAt = Date.now();
    await saveGroupsPersistent(local);
    return res.status(200).json({ status: "ok", group: decorateGroup(g) });
  }

  if (action === "join_group" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const code = extractCode(body.inviteCode);
    if (!code) return res.status(400).json({ error: "Invite link or code required." });
    const remote = await relayFetch("/api/groups/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inviteCode: code, username: uname }),
    });
    const local = await loadGroupsPersistent();
    if (remote?.group) {
      const dg = decorateGroup(remote.group);
      local[dg.id] = dg;
      await saveGroupsPersistent(local);
      return res.status(200).json({ status: "ok", group: dg });
    }
    const g = Object.values(local).find((x) => String(x.inviteCode || "").toLowerCase() === code.toLowerCase());
    if (!g) return res.status(404).json({ error: "Invalid or expired group invite link." });
    if (uname) g.members = Array.from(new Set([...(g.members || []), uname]));
    g.updatedAt = Date.now();
    await saveGroupsPersistent(local);
    return res.status(200).json({ status: "ok", group: decorateGroup(g) });
  }

  if (action === "leave_group" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    await relayFetch("/api/groups/leave", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ groupId: body.groupId, username: uname }),
    });
    const local = await loadGroupsPersistent();
    const g = local[body.groupId];
    if (g) {
      g.members = (g.members || []).filter((m) => m !== uname);
      g.admins = (g.admins || []).filter((m) => m !== uname);
      g.updatedAt = Date.now();
      await saveGroupsPersistent(local);
    }
    return res.status(200).json({ status: "ok" });
  }

  // 8. 24h Statuses / Stories
  if (action === "get_statuses") {
    const remote = await relayFetch("/api/statuses");
    const local = loadStatusesLocal();
    const map = new Map();
    for (const s of local) map.set(s.id, s);
    if (Array.isArray(remote?.statuses)) {
      for (const s of remote.statuses) map.set(s.id, s);
    }
    const list = Array.from(map.values())
      .filter((s) => (s.expiresAt || 0) > Date.now())
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return res.status(200).json({ status: "ok", statuses: list });
  }

  if (action === "post_status" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    if (!uname) return res.status(401).json({ error: "Sign in required." });
    const users = await loadUsers();
    const me = users.find((u) => cleanUser(u.username) === uname);
    const payload = {
      username: uname,
      displayName: body.displayName || me?.displayName || uname,
      pfp: body.pfp !== undefined ? body.pfp : (me?.pfp || null),
      type: body.type || (body.mediaUrl ? "image" : "text"),
      text: String(body.text || "").slice(0, 280),
      bg: body.bg || "linear-gradient(135deg,#0f172a,#312e81)",
      mediaUrl: body.mediaUrl || null,
    };
    const remote = await relayFetch("/api/statuses/post", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const st = remote?.statusItem || {
      id: `st_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`,
      ...payload,
      viewers: [],
      createdAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
    };
    const local = loadStatusesLocal();
    local.unshift(st);
    saveStatusesLocal(local);
    return res.status(200).json({ status: "ok", statusItem: st });
  }

  if (action === "view_status" && req.method === "POST") {
    const viewer = sessionUser || cleanUser(body.viewer);
    await relayFetch("/api/statuses/view", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ statusId: body.statusId, viewer }),
    });
    const local = loadStatusesLocal();
    const st = local.find((x) => x.id === body.statusId);
    if (st && viewer) {
      st.viewers = Array.from(new Set([...(st.viewers || []), viewer]));
      saveStatusesLocal(local);
    }
    return res.status(200).json({ status: "ok" });
  }

  if (action === "delete_status" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const local = loadStatusesLocal();
    const filtered = local.filter((s) => !(s.id === body.statusId && (cleanUser(s.username) === uname || uname === "as")));
    saveStatusesLocal(filtered);
    await relayFetch(`/api/statuses/${encodeURIComponent(body.statusId || "")}`, { method: "DELETE" });
    return res.status(200).json({ status: "ok" });
  }

  // 9. Message Mutations: Edit, Delete, React, Pin, Poll Vote
  if (action === "edit_message" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const { chatId, messageId, text } = body;
    await relayFetch("/api/messages/edit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, messageId, username: uname, text }),
    });
    const msgs = await loadChatMessages(chatId);
    const m = msgs.find((x) => x.id === messageId);
    if (m && (cleanUser(m.sender) === uname || uname === "as")) {
      m.text = String(text || "").trim();
      m.editedAt = Date.now();
      await persistChatNow(chatId).catch(() => {});
    }
    const meta = loadMetaLocal();
    meta[chatId] = meta[chatId] || {};
    meta[chatId][messageId] = { ...(meta[chatId][messageId] || {}), text: String(text || "").trim(), editedAt: Date.now() };
    saveMetaLocal(meta);
    return res.status(200).json({ status: "ok", text: String(text || "").trim(), editedAt: Date.now() });
  }

  if (action === "delete_message" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const { chatId, messageId, forAll } = body;
    await relayFetch("/api/messages/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, messageId, username: uname, forAll: Boolean(forAll) }),
    });
    const msgs = await loadChatMessages(chatId);
    const m = msgs.find((x) => x.id === messageId);
    if (m) {
      if (forAll && (cleanUser(m.sender) === uname || uname === "as")) {
        m.deletedForAll = true;
        m.text = "";
        m.mediaUrl = null;
      } else {
        m.deletedFor = Array.from(new Set([...(m.deletedFor || []), uname]));
      }
      await persistChatNow(chatId).catch(() => {});
    }
    return res.status(200).json({ status: "ok" });
  }

  if (action === "react_message" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const { chatId, messageId, emoji } = body;
    const remote = await relayFetch("/api/messages/react", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, messageId, username: uname, emoji }),
    });
    const msgs = await loadChatMessages(chatId);
    const m = msgs.find((x) => x.id === messageId);
    let reactions = remote?.reactions || (m?.reactions || {});
    if (!remote?.reactions) {
      if (!Array.isArray(reactions[emoji])) reactions[emoji] = [];
      if (reactions[emoji].includes(uname)) {
        reactions[emoji] = reactions[emoji].filter((x) => x !== uname);
        if (!reactions[emoji].length) delete reactions[emoji];
      } else {
        reactions[emoji].push(uname);
      }
    }
    if (m) {
      m.reactions = reactions;
      await persistChatNow(chatId).catch(() => {});
    }
    return res.status(200).json({ status: "ok", reactions });
  }

  if (action === "pin_message" && req.method === "POST") {
    const { chatId, messageId, pinned } = body;
    await relayFetch("/api/messages/pin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, messageId, pinned: Boolean(pinned) }),
    });
    const msgs = await loadChatMessages(chatId);
    const m = msgs.find((x) => x.id === messageId);
    if (m) {
      m.pinned = Boolean(pinned);
      await persistChatNow(chatId).catch(() => {});
    }
    return res.status(200).json({ status: "ok", pinned: Boolean(pinned) });
  }

  if (action === "vote_poll" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    const { chatId, messageId, optionIndex } = body;
    const remote = await relayFetch("/api/messages/poll-vote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chatId, messageId, optionIndex, username: uname }),
    });
    const msgs = await loadChatMessages(chatId);
    const m = msgs.find((x) => x.id === messageId);
    if (remote?.poll && m) {
      m.poll = remote.poll;
      await persistChatNow(chatId).catch(() => {});
      return res.status(200).json({ status: "ok", poll: remote.poll });
    }
    if (m?.poll) {
      const idx = Number(optionIndex);
      if (!m.poll.multi) {
        for (const opt of m.poll.options) opt.votes = (opt.votes || []).filter((x) => x !== uname);
      }
      const cur = m.poll.options[idx].votes || [];
      m.poll.options[idx].votes = cur.includes(uname) ? cur.filter((x) => x !== uname) : [...cur, uname];
      await persistChatNow(chatId).catch(() => {});
      return res.status(200).json({ status: "ok", poll: m.poll });
    }
    return res.status(404).json({ error: "Poll not found." });
  }

  // 10. User Chat Preferences (Pin / Mute / Archive / Starred / readAt)
  if (action === "get_prefs") {
    const uname = sessionUser || cleanUser(url.searchParams.get("username"));
    const all = loadPrefsLocal();
    return res.status(200).json({
      status: "ok",
      prefs: all[uname] || { pinned: [], muted: [], archived: [], starred: [], readAt: {} },
    });
  }

  if (action === "update_prefs" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username);
    if (!uname) return res.status(401).json({ error: "Sign in required." });
    const all = loadPrefsLocal();
    const cur = all[uname] || { pinned: [], muted: [], archived: [], starred: [], readAt: {} };
    for (const k of ["pinned", "muted", "archived", "starred"]) {
      if (Array.isArray(body[k])) cur[k] = body[k];
    }
    if (body.readAt && typeof body.readAt === "object") {
      cur.readAt = { ...(cur.readAt || {}), ...body.readAt };
    }
    all[uname] = cur;
    savePrefsLocal(all);
    return res.status(200).json({ status: "ok", prefs: cur });
  }

  // 11. TUNSA AI Agent (Powered by ASCloud — static site deploy/edit, audio & YT fetchers, zero provider leaks!)
  if (action === "tunsa_reply" && req.method === "POST") {
    const uname = sessionUser || cleanUser(body.username) || "user";
    const chatId = String(body.chatId || `ai_tunsa_${uname}`).trim();
    const rawPrompt = String(body.prompt || "").replace(/@tunsa\b/gi, "").trim();
    const isDirectAiChat = chatId.startsWith("ai_tunsa_");
    const host = req.headers?.host || "asllm.vercel.app";

    const msgs = await loadChatMessages(chatId).catch(() => []);
    const history = Array.isArray(msgs) ? msgs.slice(-12) : [];

    let agentResult;
    try {
      agentResult = await runTunsaAgent({
        prompt: rawPrompt,
        history,
        username: uname,
        isDirectAiChat,
        host,
      });
    } catch (err) {
      return res.status(502).json({ error: err?.message || "TUNSA AI is briefly busy on ASCloud. Try again." });
    }

    const replyText = agentResult?.replyText || "";
    const agentData = agentResult?.agentData || null;
    const agentTrace = agentResult?.agentTrace || null;
    if (!replyText) {
      return res.status(502).json({ error: "TUNSA AI is briefly busy on ASCloud. Try again." });
    }

    const promptMsgId = body.userMsg?.id || body.replyTo?.id || null;
    const replyToObj = body.replyTo?.id ? {
      id: body.replyTo.id,
      sender: cleanUser(body.replyTo.sender || uname),
      senderName: body.replyTo.senderName || uname,
      text: String(body.replyTo.text || "").slice(0, 140),
      mediaType: body.replyTo.mediaType || null,
    } : null;

    const currentList = await loadChatMessages(chatId);
    // Merge the triggering user prompt message first so cold containers never drop it!
    if (body.userMsg?.id && !currentList.some((x) => x.id === body.userMsg.id)) {
      currentList.push({
        ...body.userMsg,
        chatId,
        _pending: false,
      });
    }
    const maxExistingTs = currentList.reduce((mx, x) => Math.max(mx, Number(x.timestamp || 0)), 0);
    const aiTs = Math.max(Date.now(), Number(body.userMsg?.timestamp || 0) + 2, maxExistingTs + 2);

    const aiMsg = {
      id: `tunsa_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
      chatId,
      sender: "tunsa",
      senderName: "TUNSA AI",
      senderPfp: "/icons/tunsa-ai.svg",
      senderVerified: true,
      isAi: true,
      promptMsgId,
      recipient: isDirectAiChat ? uname : null,
      text: replyText,
      agentData,
      agentTrace,
      mediaType: null,
      mediaUrl: null,
      replyTo: replyToObj,
      reactions: {},
      editedAt: null,
      deletedForAll: false,
      deletedFor: [],
      pinned: false,
      readBy: [uname, "tunsa"],
      timestamp: aiTs,
      status: "read",
    };

    try {
      if (!currentList.some((x) => x.id === aiMsg.id)) {
        currentList.push(aiMsg);
      }
      currentList.sort((a, b) => {
        if (b.promptMsgId && b.promptMsgId === a.id) return -1;
        if (a.promptMsgId && a.promptMsgId === b.id) return 1;
        return (Number(a.timestamp || 0) - Number(b.timestamp || 0)) || ((a.isAi ? 1 : 0) - (b.isAi ? 1 : 0));
      });
      await persistChatNow(chatId).catch(() => {});
      await relayFetch("/api/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(aiMsg),
      }, 2500);
    } catch {}

    return res.status(200).json({ status: "ok", message: aiMsg });
  }

  // 12. Direct YouTube Audio Stream / Download Proxy (Range-aware, same-IP resolver!)
  if (action === "yt_audio" && (req.method === "GET" || req.method === "HEAD")) {
    const vid = String(url.searchParams.get("vid") || req.query?.vid || "").trim();
    const isDl = url.searchParams.get("dl") === "1" || req.query?.dl === "1";
    const fbRaw = String(url.searchParams.get("fb") || req.query?.fb || "").trim();
    const safeFb = /^https:\/\/audio-ssl\.itunes\.apple\.com\//i.test(fbRaw) ? fbRaw : "";
    const dlName = String(url.searchParams.get("name") || "song").replace(/[^\w\s-]/g, "").trim().slice(0, 60) || "song";

    if (!/^[A-Za-z0-9_-]{8,15}$/.test(vid)) {
      return res.status(400).json({ error: "Invalid video ID." });
    }

    const resolved = await resolveYouTubeAudio(vid);
    if (!resolved.playable || !resolved.formats.length) {
      if (safeFb) {
        res.setHeader("Location", `/api/msg?action=audio_proxy&url=${encodeURIComponent(safeFb)}${isDl ? `&dl=1&name=${encodeURIComponent(dlName)}` : ""}`);
        return res.status(302).end();
      }
      return res.status(502).json({ error: resolved.reason || "Audio stream temporarily unavailable." });
    }

    // For direct download on Vercel serverless limit, prefer format <= 4.3 MB when possible
    const MAX_DL_BYTES = 4300000;
    let chosen = resolved.formats[0];
    if (isDl) {
      const fits = resolved.formats.filter((f) => !f.contentLength || f.contentLength <= MAX_DL_BYTES);
      chosen = fits[0] || resolved.formats[resolved.formats.length - 1];
    } else {
      chosen = resolved.formats.find((f) => f.itag === 140) || resolved.formats[0];
    }

    const reqRange = req.headers?.range ? String(req.headers.range) : null;
    const hdrs = {
      "User-Agent": "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)",
    };
    if (reqRange) hdrs.Range = reqRange;

    try {
      const up = await fetch(chosen.url, { headers: hdrs, signal: AbortSignal.timeout(25000) });
      if (!up.ok && up.status !== 206) {
        if (safeFb) {
          res.setHeader("Location", safeFb);
          return res.status(302).end();
        }
        return res.status(502).json({ error: `Upstream audio returned HTTP ${up.status}` });
      }
      res.setHeader("Content-Type", chosen.mime || "audio/mp4");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=1800");
      if (isDl) res.setHeader("Content-Disposition", `attachment; filename="${dlName}.m4a"`);
      else res.setHeader("Content-Disposition", `inline; filename="${dlName}.m4a"`);
      if (up.headers.get("content-length")) res.setHeader("Content-Length", up.headers.get("content-length"));
      if (up.headers.get("content-range")) res.setHeader("Content-Range", up.headers.get("content-range"));
      res.status(up.status);
      if (req.method === "HEAD" || !up.body) return res.end();
      const reader = up.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value?.length && !res.write(Buffer.from(value))) {
          await new Promise((ok) => res.once("drain", ok));
        }
      }
      return res.end();
    } catch (err) {
      if (safeFb) {
        res.setHeader("Location", safeFb);
        return res.status(302).end();
      }
      return res.status(502).json({ error: err.message || "Audio stream interrupted." });
    }
  }

  // 12b. Official Audio Proxy (rewrites Apple's misleading audio/x-m4p -> audio/mp4 so EVERY browser plays cleanly!)
  if (action === "audio_proxy" && (req.method === "GET" || req.method === "HEAD")) {
    const rawUrl = String(url.searchParams.get("url") || req.query?.url || "").trim();
    const isDl = url.searchParams.get("dl") === "1" || req.query?.dl === "1";
    const dlName = String(url.searchParams.get("name") || "song").replace(/[^\w\s-]/g, "").trim().slice(0, 60) || "song";
    if (!/^https:\/\/audio-ssl\.itunes\.apple\.com\//i.test(rawUrl)) {
      return res.status(400).json({ error: "Disallowed audio source." });
    }
    const hdrs = { "User-Agent": "Mozilla/5.0 (compatible; ASCloud-Audio/1.0)" };
    if (req.headers?.range) hdrs.Range = String(req.headers.range);
    try {
      const up = await fetch(rawUrl, { headers: hdrs, redirect: "follow", signal: AbortSignal.timeout(20000) });
      if (!up.ok && up.status !== 206) {
        return res.status(502).json({ error: `Upstream audio returned HTTP ${up.status}` });
      }
      res.setHeader("Content-Type", "audio/mp4");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Content-Disposition", `${isDl ? "attachment" : "inline"}; filename="${dlName}.m4a"`);
      if (up.headers.get("content-length")) res.setHeader("Content-Length", up.headers.get("content-length"));
      if (up.headers.get("content-range")) res.setHeader("Content-Range", up.headers.get("content-range"));
      res.status(up.status);
      if (req.method === "HEAD" || !up.body) return res.end();
      const reader = up.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value?.length && !res.write(Buffer.from(value))) {
          await new Promise((ok) => res.once("drain", ok));
        }
      }
      return res.end();
    } catch (err) {
      return res.status(502).json({ error: err.message || "Audio proxy error." });
    }
  }

  // 13. TempMail Endpoints (Create / Inbox List / Read Message)
  if (action === "tempmail_create" && req.method === "POST") {
    try {
      const mail = await createTempMail();
      return res.status(200).json({ status: "ok", ...mail });
    } catch (err) {
      return res.status(502).json({ error: err.message || "Could not create temp mail." });
    }
  }

  if (action === "tempmail_inbox" && req.method === "POST") {
    try {
      const data = await listTempMailInbox(body.inboxToken);
      return res.status(200).json({ status: "ok", ...data });
    } catch (err) {
      return res.status(err.status || 502).json({ error: err.message || "Could not load inbox." });
    }
  }

  if (action === "tempmail_message" && req.method === "POST") {
    try {
      const msg = await readTempMailMessage(body.inboxToken, body.mailId);
      return res.status(200).json({ status: "ok", message: msg });
    } catch (err) {
      return res.status(err.status || 502).json({ error: err.message || "Could not load message." });
    }
  }

  // 14. Multi-Stage Autonomous Static Site Builder Steps (5 real runs: plan -> design_css -> build_html -> build_js -> qa_deploy)
  if (action === "site_build_step" && req.method === "POST") {
    const stage = String(body.stage || "").trim();
    const spec = String(body.spec || "").replace(/@tunsa\b/gi, "").trim();
    const t0 = Date.now();
    try {
      if (stage === "plan") {
        if (!spec) return res.status(400).json({ error: "Site brief required." });
        const plan = await runSitePlan(spec);
        return res.status(200).json({
          status: "ok",
          stage,
          plan,
          ms: Date.now() - t0,
          detail: `${(plan.sections || []).length} sections · ${plan.title}`,
        });
      }
      if (stage === "design_css") {
        const css = await runSiteCss(spec, body.plan || {});
        const kb = (Buffer.byteLength(css, "utf8") / 1024).toFixed(1);
        return res.status(200).json({ status: "ok", stage, css, ms: Date.now() - t0, detail: `${kb} KB CSS` });
      }
      if (stage === "build_html") {
        const html = await runSiteHtml(spec, body.plan || {}, body.css || "");
        const kb = (Buffer.byteLength(html, "utf8") / 1024).toFixed(1);
        return res.status(200).json({ status: "ok", stage, html, ms: Date.now() - t0, detail: `${kb} KB HTML` });
      }
      if (stage === "build_js") {
        const js = await runSiteJs(spec, body.plan || {}, body.html || "");
        const kb = (Buffer.byteLength(js, "utf8") / 1024).toFixed(1);
        return res.status(200).json({ status: "ok", stage, js, ms: Date.now() - t0, detail: `${kb} KB JS` });
      }
      if (stage === "qa_deploy") {
        const uname = sessionUser || cleanUser(body.username) || "user";
        const chatId = String(body.chatId || `ai_tunsa_${uname}`).trim();
        const isDirectAiChat = chatId.startsWith("ai_tunsa_");
        const host = req.headers?.host || "asllm.vercel.app";
        const qa = runSiteQaAudit({ html: body.html || "", css: body.css || "", js: body.js || "", plan: body.plan || {} });
        const stepTimings = Array.isArray(body.stepTimings) ? body.stepTimings : [];
        const qaDetail = qa.issuesFixed.length ? `${qa.issuesFixed.length} auto-fixed · ${qa.sizeKb} KB` : `${qa.sizeKb} KB · 3 files`;
        const allSteps = [
          ...stepTimings.map((s) => ({
            label: String(s.label || "Build step"),
            detail: String(s.detail || ""),
            ms: Math.max(10, Math.round(Number(s.ms || 0))),
            status: "done",
          })),
          {
            label: "QA audit & live deploy",
            detail: qaDetail,
            ms: 0, // updated below
            status: "done",
          },
        ];
        const deployed = await deployBuiltSite({
          files: qa.files,
          plan: body.plan || {},
          username: uname,
          host,
          steps: allSteps,
          totalMs: Number(body.totalMs || 0),
        });
        const depMs = Date.now() - t0;
        deployed.agentTrace.steps[deployed.agentTrace.steps.length - 1].ms = Math.max(20, depMs);
        deployed.agentTrace.totalMs = deployed.agentTrace.steps.reduce((s, x) => s + Number(x.ms || 0), 0);

        const promptMsgId = body.userMsg?.id || body.replyTo?.id || null;
        const replyToObj = body.replyTo?.id ? {
          id: body.replyTo.id,
          sender: cleanUser(body.replyTo.sender || uname),
          senderName: body.replyTo.senderName || uname,
          text: String(body.replyTo.text || "").slice(0, 140),
          mediaType: body.replyTo.mediaType || null,
        } : null;

        const currentList = await loadChatMessages(chatId);
        if (body.userMsg?.id && !currentList.some((x) => x.id === body.userMsg.id)) {
          currentList.push({ ...body.userMsg, chatId, _pending: false });
        }
        const maxExistingTs = currentList.reduce((mx, x) => Math.max(mx, Number(x.timestamp || 0)), 0);
        const aiTs = Math.max(Date.now(), Number(body.userMsg?.timestamp || 0) + 2, maxExistingTs + 2);

        const aiMsg = {
          id: `tunsa_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
          chatId,
          sender: "tunsa",
          senderName: "TUNSA AI",
          senderPfp: "/icons/tunsa-ai.svg",
          senderVerified: true,
          isAi: true,
          promptMsgId,
          recipient: isDirectAiChat ? uname : null,
          text: deployed.replyText,
          agentData: deployed.agentData,
          agentTrace: deployed.agentTrace,
          mediaType: null,
          mediaUrl: null,
          replyTo: replyToObj,
          reactions: {},
          editedAt: null,
          deletedForAll: false,
          deletedFor: [],
          pinned: false,
          readBy: [uname, "tunsa"],
          timestamp: aiTs,
          status: "read",
        };

        try {
          currentList.push(aiMsg);
          currentList.sort((a, b) => {
            if (b.promptMsgId && b.promptMsgId === a.id) return -1;
            if (a.promptMsgId && a.promptMsgId === b.id) return 1;
            return (Number(a.timestamp || 0) - Number(b.timestamp || 0)) || ((a.isAi ? 1 : 0) - (b.isAi ? 1 : 0));
          });
          await Promise.race([
            persistChatNow(chatId).catch(() => {}),
            new Promise((ok) => setTimeout(ok, 4000)),
          ]);
          relayFetch("/api/messages/send", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aiMsg) }, 2500).catch(() => {});
        } catch {}

        return res.status(200).json({ status: "ok", message: aiMsg });
      }
      return res.status(400).json({ error: `Unknown build stage: ${stage}` });
    } catch (err) {
      return res.status(err.status || 502).json({ error: err.message || `Build step "${stage}" failed.` });
    }
  }

  return res.status(400).json({ error: `Unknown Cadence action: ${action}` });
}
