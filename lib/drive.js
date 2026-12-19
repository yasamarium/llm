// lib/drive.js - AS Drive Per-Account Release Storage & Viewer Streaming Engine
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const DRIVE_OWNER = "ugv0";
export const DRIVE_REPO = "as-drive";
export const DRIVE_QUOTA_BYTES = 100 * 1024 * 1024 * 1024; // 100 GB per account

const UA = "AS-Drive/1.0";

export function cleanDriveUser(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9._-]/g, "")
    .replace(/\.+$/g, "")
    .slice(0, 36);
}

export function sanitizeShareId(raw) {
  const s = String(raw || "").trim();
  return /^[A-Za-z0-9_-]{4,36}$/.test(s) ? s : "";
}

export function sanitizeFolderId(raw) {
  const s = String(raw || "").trim();
  return /^[A-Za-z0-9_-]{4,36}$/.test(s) ? s : "";
}

export function sanitizeFolderName(raw) {
  const s = String(raw || "")
    .replace(/[<>:"\\|?*\x00-\x1f]/g, "")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "")
    .trim()
    .slice(0, 60);
  return s || "Root";
}

function getAuthSecret(ugvToken) {
  return crypto.createHash("sha256").update(String(ugvToken || "")).digest("hex").substring(0, 32);
}

export function extractSessionToken(req, body = null) {
  const auth = req.headers?.authorization || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  const xHdr = req.headers?.["x-as-session"];
  if (xHdr) return String(xHdr).trim();
  if (req.query?.token) return String(req.query.token).trim();
  if (body?.token) return String(body.token).trim();
  return "";
}

export function verifyDriveSession(req, ugvToken, body = null) {
  try {
    const token = extractSessionToken(req, body);
    if (!token) return null;
    const raw = Buffer.from(token, "base64").toString("utf8");
    const parts = raw.split(":");
    if (parts.length !== 3) return null;
    const [username, expiresStr, sig] = parts;
    if (!username || !expiresStr || !sig) return null;
    if (Date.now() > Number(expiresStr)) return null;
    const expected = crypto
      .createHmac("sha256", getAuthSecret(ugvToken))
      .update(`${username}:${expiresStr}`)
      .digest("hex");
    if (sig.length !== expected.length) return null;
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const clean = cleanDriveUser(username);
    return clean ? { username: clean, rawUsername: username } : null;
  } catch {
    return null;
  }
}

function ghHeaders(ugvToken, contentType = null) {
  const h = {
    Authorization: `Bearer ${ugvToken}`,
    Accept: "application/vnd.github.v3+json",
    "User-Agent": UA,
  };
  if (contentType) h["Content-Type"] = contentType;
  return h;
}

export async function getOrCreateDriveRelease(tagName, label, ugvToken, createIfMissing = true) {
  const tagUrl = `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/releases/tags/${encodeURIComponent(tagName)}`;
  let rel = await fetch(tagUrl, { headers: ghHeaders(ugvToken) });
  if (rel.status === 404 && createIfMissing) {
    rel = await fetch(`https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/releases`, {
      method: "POST",
      headers: ghHeaders(ugvToken, "application/json"),
      body: JSON.stringify({
        tag_name: tagName,
        name: label || `AS Drive (${tagName})`,
        draft: false,
        prerelease: false,
      }),
    });
    if (rel.status === 422) {
      // Handle concurrent release creation race
      rel = await fetch(tagUrl, { headers: ghHeaders(ugvToken) });
    }
  }
  if (!rel.ok) return null;
  const data = await rel.json();
  return data?.id ? { id: String(data.id), tag: data.tag_name || tagName } : null;
}

async function listReleaseAssets(releaseId, ugvToken) {
  const assets = [];
  for (let page = 1; page <= 12; page++) {
    const res = await fetch(
      `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/releases/${releaseId}/assets?per_page=100&page=${page}`,
      { headers: ghHeaders(ugvToken) }
    );
    if (!res.ok) break;
    const batch = await res.json();
    if (!Array.isArray(batch) || !batch.length) break;
    assets.push(...batch);
    if (batch.length < 100) break;
  }
  return assets;
}

export async function computeUserDriveUsage(cleanUser, ugvToken) {
  const primaryTag = `drive-${cleanUser}`;
  const buckets = [];
  const primary = await getOrCreateDriveRelease(primaryTag, `AS Drive (@${cleanUser})`, ugvToken, false);
  if (!primary) {
    return { buckets: [], assets: [], usedBytes: 0, quotaBytes: DRIVE_QUOTA_BYTES };
  }
  buckets.push({ idx: 0, ...primary });

  for (let i = 1; i <= 25; i++) {
    const tag = `${primaryTag}-c${i}`;
    const b = await getOrCreateDriveRelease(tag, `AS Drive (@${cleanUser} • ${i})`, ugvToken, false);
    if (!b) break;
    buckets.push({ idx: i, ...b });
  }

  const perBucketAssets = await Promise.all(
    buckets.map(async (b) => {
      const list = await listReleaseAssets(b.id, ugvToken);
      return list.map((a) => ({ ...a, _bucketTag: b.tag, _bucketId: b.id, _bucketIdx: b.idx }));
    })
  );

  const assets = perBucketAssets.flat();
  let usedBytes = 0;
  for (const a of assets) {
    if (a?.name && !a.name.endsWith(".asdrive")) {
      usedBytes += Number(a.size || 0);
    }
  }
  return { buckets, assets, usedBytes, quotaBytes: DRIVE_QUOTA_BYTES };
}

async function uploadAssetRaw(releaseId, filename, buffer, contentType, ugvToken) {
  const upUrl = `https://uploads.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(filename)}`;
  return fetch(upUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ugvToken}`,
      "Content-Type": contentType || "application/octet-stream",
      "User-Agent": UA,
    },
    body: buffer,
  });
}

async function uploadAssetToUserBucket({ cleanUser, filename, buffer, contentType, ugvToken, preferredIdx = 0 }) {
  const baseTag = `drive-${cleanUser}`;
  let currentName = filename;

  for (let idx = preferredIdx; idx <= preferredIdx + 6; idx++) {
    const tag = idx === 0 ? baseTag : `${baseTag}-c${idx}`;
    const label = idx === 0 ? `AS Drive (@${cleanUser})` : `AS Drive (@${cleanUser} • ${idx})`;
    const rel = await getOrCreateDriveRelease(tag, label, ugvToken, true);
    if (!rel) throw new Error("Unable to provision account drive storage bucket.");

    let upRes = await uploadAssetRaw(rel.id, currentName, buffer, contentType, ugvToken);
    if (upRes.status === 422) {
      let errBody = "";
      try {
        errBody = await upRes.text();
      } catch {}
      if (errBody.includes("already_exists")) {
        const rand = crypto.randomBytes(2).toString("hex");
        const dot = currentName.lastIndexOf(".");
        currentName = dot > 0
          ? `${currentName.slice(0, dot)}_${rand}${currentName.slice(dot)}`
          : `${currentName}_${rand}`;
        upRes = await uploadAssetRaw(rel.id, currentName, buffer, contentType, ugvToken);
      }
      if (upRes.status === 422) {
        // Asset cap in this release bucket reached; roll to next overflow release
        continue;
      }
    }

    if (!upRes.ok) {
      throw new Error(`Drive storage upload failed (HTTP ${upRes.status}).`);
    }
    const asset = await upRes.json();
    return { asset, bucketTag: rel.tag, bucketId: rel.id, bucketIdx: idx };
  }
  throw new Error("Drive bucket allocation limit exceeded.");
}

async function deleteReleaseAsset(assetId, ugvToken) {
  if (!assetId) return;
  await fetch(`https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/releases/assets/${assetId}`, {
    method: "DELETE",
    headers: ghHeaders(ugvToken),
  }).catch(() => null);
}

async function getShareRecord(shareId, ugvToken) {
  const safeId = sanitizeShareId(shareId);
  if (!safeId) return null;
  const res = await fetch(
    `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/shares/${encodeURIComponent(safeId)}.json`,
    { headers: ghHeaders(ugvToken) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.content) return null;
  const record = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
  return { record, sha: data.sha };
}

async function putShareRecord(shareId, record, ugvToken, sha = null) {
  const safeId = sanitizeShareId(shareId);
  const url = `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/shares/${encodeURIComponent(safeId)}.json`;
  const payload = {
    message: sha ? `Update drive share ${safeId}` : `Create drive share ${safeId}`,
    content: Buffer.from(JSON.stringify(record), "utf8").toString("base64"),
  };
  if (sha) payload.sha = sha;

  let res = await fetch(url, {
    method: "PUT",
    headers: ghHeaders(ugvToken, "application/json"),
    body: JSON.stringify(payload),
  });

  if (res.status === 409 && sha) {
    const latest = await getShareRecord(safeId, ugvToken);
    if (latest?.sha) {
      payload.sha = latest.sha;
      res = await fetch(url, {
        method: "PUT",
        headers: ghHeaders(ugvToken, "application/json"),
        body: JSON.stringify(payload),
      });
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to commit drive share index (HTTP ${res.status}).`);
  }
  return res.json();
}

async function deleteShareRecord(shareId, sha, ugvToken) {
  const safeId = sanitizeShareId(shareId);
  if (!safeId || !sha) return;
  await fetch(
    `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/shares/${encodeURIComponent(safeId)}.json`,
    {
      method: "DELETE",
      headers: ghHeaders(ugvToken, "application/json"),
      body: JSON.stringify({ message: `Delete drive share ${safeId}`, sha }),
    }
  ).catch(() => null);
}

async function generateUniqueShareId(ugvToken) {
  for (let i = 0; i < 6; i++) {
    const id = crypto.randomBytes(6).toString("base64url");
    const existing = await getShareRecord(id, ugvToken);
    if (!existing) return id;
  }
  return `${crypto.randomBytes(4).toString("base64url")}${Date.now().toString(36).slice(-3)}`;
}

async function getUserFoldersRecord(cleanUser, ugvToken) {
  const safeUser = cleanDriveUser(cleanUser);
  if (!safeUser) return { folders: [], sha: null };
  const res = await fetch(
    `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/folders/u_${encodeURIComponent(safeUser)}.json`,
    { headers: ghHeaders(ugvToken) }
  );
  if (!res.ok) return { folders: [], sha: null };
  const data = await res.json();
  if (!data?.content) return { folders: [], sha: data?.sha || null };
  try {
    const parsed = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
    return { folders: Array.isArray(parsed) ? parsed : [], sha: data.sha };
  } catch {
    return { folders: [], sha: data.sha };
  }
}

async function putUserFoldersRecord(cleanUser, folders, ugvToken, sha = null) {
  const safeUser = cleanDriveUser(cleanUser);
  const url = `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/folders/u_${encodeURIComponent(safeUser)}.json`;
  const payload = {
    message: sha ? `Update drive folders for ${safeUser}` : `Create drive folders for ${safeUser}`,
    content: Buffer.from(JSON.stringify(folders), "utf8").toString("base64"),
  };
  if (sha) payload.sha = sha;

  let res = await fetch(url, {
    method: "PUT",
    headers: ghHeaders(ugvToken, "application/json"),
    body: JSON.stringify(payload),
  });

  if (res.status === 409 && sha) {
    const latest = await getUserFoldersRecord(safeUser, ugvToken);
    if (latest?.sha) {
      payload.sha = latest.sha;
      res = await fetch(url, {
        method: "PUT",
        headers: ghHeaders(ugvToken, "application/json"),
        body: JSON.stringify(payload),
      });
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to update folder index (HTTP ${res.status}).`);
  }
  return res.json();
}

async function getFolderShareRecord(folderId, ugvToken) {
  const safeId = sanitizeFolderId(folderId);
  if (!safeId) return null;
  const res = await fetch(
    `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/folders/share-${encodeURIComponent(safeId)}.json`,
    { headers: ghHeaders(ugvToken) }
  );
  if (!res.ok) return null;
  const data = await res.json();
  if (!data?.content) return null;
  try {
    const folder = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
    return folder?.folderId ? { folder, sha: data.sha } : null;
  } catch {
    return null;
  }
}

async function putFolderShareRecord(folderId, folderObj, ugvToken, sha = null) {
  const safeId = sanitizeFolderId(folderId);
  const url = `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/folders/share-${encodeURIComponent(safeId)}.json`;
  const payload = {
    message: sha ? `Update drive folder share ${safeId}` : `Create drive folder share ${safeId}`,
    content: Buffer.from(JSON.stringify(folderObj), "utf8").toString("base64"),
  };
  if (sha) payload.sha = sha;

  let res = await fetch(url, {
    method: "PUT",
    headers: ghHeaders(ugvToken, "application/json"),
    body: JSON.stringify(payload),
  });

  if (res.status === 409 && sha) {
    const latest = await getFolderShareRecord(safeId, ugvToken);
    if (latest?.sha) {
      payload.sha = latest.sha;
      res = await fetch(url, {
        method: "PUT",
        headers: ghHeaders(ugvToken, "application/json"),
        body: JSON.stringify(payload),
      });
    }
  }
  if (!res.ok) {
    throw new Error(`Failed to commit folder share record (HTTP ${res.status}).`);
  }
  return res.json();
}

async function deleteFolderShareRecord(folderId, sha, ugvToken) {
  const safeId = sanitizeFolderId(folderId);
  if (!safeId || !sha) return;
  await fetch(
    `https://api.github.com/repos/${DRIVE_OWNER}/${DRIVE_REPO}/contents/folders/share-${encodeURIComponent(safeId)}.json`,
    {
      method: "DELETE",
      headers: ghHeaders(ugvToken, "application/json"),
      body: JSON.stringify({ message: `Delete drive folder share ${safeId}`, sha }),
    }
  ).catch(() => null);
}

async function generateUniqueFolderId(ugvToken) {
  for (let i = 0; i < 6; i++) {
    const id = crypto.randomBytes(6).toString("base64url");
    const existing = await getFolderShareRecord(id, ugvToken);
    if (!existing) return id;
  }
  return `${crypto.randomBytes(4).toString("base64url")}${Date.now().toString(36).slice(-3)}`;
}

export function serializeDriveFolder(folder, req, isOwner = false, stats = null) {
  const origin = getBaseOrigin(req);
  const fid = folder.folderId;
  return {
    folderId: fid,
    name: folder.name,
    isPublic: folder.isPublic !== false,
    owner: folder.owner,
    isOwner: Boolean(isOwner),
    fileCount: Number(stats?.fileCount || 0),
    totalBytes: Number(stats?.totalBytes || 0),
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt || folder.createdAt,
    shareUrl: `${origin}/f/${encodeURIComponent(fid)}`,
  };
}

async function listUserManifestRecords(assets, ugvToken) {
  const manifestAssets = assets.filter((a) => a?.name && a.name.endsWith(".asdrive"));
  const records = [];
  for (let i = 0; i < manifestAssets.length; i += 10) {
    const batch = manifestAssets.slice(i, i + 10);
    const parsedBatch = await Promise.all(
      batch.map(async (ma) => {
        try {
          const r = await fetchDriveReleaseAsset(ma._bucketTag, ma.name);
          if (!r.ok) return null;
          const m = await r.json();
          if (!m?.shareId) return null;
          return { record: m, manifestAssetId: ma.id };
        } catch {
          return null;
        }
      })
    );
    for (const item of parsedBatch) {
      if (item) records.push(item);
    }
  }
  return records;
}

async function rewriteFileFolderAssignment(entry, newFolder, cleanUser, ugvToken) {
  const record = { ...entry.record, folder: newFolder, updatedAt: new Date().toISOString() };
  const oldManifestId = record.manifestAssetId || entry.manifestAssetId;
  const newManifest = await uploadAssetToUserBucket({
    cleanUser,
    filename: record.manifestName || `${record.shareId}.asdrive`,
    buffer: Buffer.from(JSON.stringify(record), "utf8"),
    contentType: "application/json",
    ugvToken,
  });
  record.manifestAssetId = newManifest.asset.id;
  if (oldManifestId && String(oldManifestId) !== String(newManifest.asset.id)) {
    await deleteReleaseAsset(oldManifestId, ugvToken);
  }
  const latestShare = await getShareRecord(record.shareId, ugvToken);
  await putShareRecord(record.shareId, record, ugvToken, latestShare?.sha || null);
  return record;
}

async function fetchDriveReleaseAsset(bucketTag, assetName, rangeHeader = null) {
  const url = `https://github.com/${DRIVE_OWNER}/${DRIVE_REPO}/releases/download/${encodeURIComponent(bucketTag)}/${encodeURIComponent(assetName)}`;
  const headers = { "User-Agent": UA };
  if (rangeHeader) headers.Range = rangeHeader;
  return fetch(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(45000),
  });
}

function getBaseOrigin(req) {
  const proto = req.headers?.["x-forwarded-proto"] || "https";
  const host = req.headers?.host || "asllm.vercel.app";
  return `${proto}://${host}`;
}

export function serializeDriveFile(record, req, isOwner = false) {
  const origin = getBaseOrigin(req);
  const sid = record.shareId;
  return {
    shareId: sid,
    name: record.name,
    size: Number(record.size || 0),
    contentType: record.contentType || "application/octet-stream",
    folder: record.folder || "Root",
    isPublic: record.isPublic !== false,
    owner: record.owner,
    isOwner: Boolean(isOwner),
    chunked: Boolean(record.chunked),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt || record.createdAt,
    shareUrl: `${origin}/d/${encodeURIComponent(sid)}`,
    streamUrl: `/api/upload?action=drive_stream&id=${encodeURIComponent(sid)}`,
    downloadUrl: `/api/upload?action=drive_stream&id=${encodeURIComponent(sid)}&download=1`,
  };
}

function buildContentDisposition(filename, isDownload) {
  const clean = String(filename || "file").replace(/["\r\n]/g, "_");
  const mode = isDownload ? "attachment" : "inline";
  return `${mode}; filename="${clean}"; filename*=UTF-8''${encodeURIComponent(clean)}`;
}

function parseSingleRangeHeader(rangeHeader, totalSize) {
  if (!rangeHeader) return { status: 200, start: 0, end: totalSize - 1 };
  const m = String(rangeHeader).match(/bytes=(\d*)-(\d*)/i);
  if (!m) return { status: 200, start: 0, end: totalSize - 1 };
  const rawStart = m[1];
  const rawEnd = m[2];
  let start = rawStart ? parseInt(rawStart, 10) : Math.max(0, totalSize - parseInt(rawEnd || "0", 10));
  let end = rawStart && rawEnd ? parseInt(rawEnd, 10) : rawStart ? totalSize - 1 : totalSize - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= totalSize || start > end) {
    return { invalid: true };
  }
  return { status: 206, start, end };
}

async function handleDriveStream(req, res, helpers) {
  const shareId = sanitizeShareId(req.query?.id || "");
  if (!shareId) return res.status(400).json({ error: "Valid share ID is required." });

  const found = await getShareRecord(shareId, helpers.UGV0_TOKEN);
  if (!found?.record) {
    return res.status(404).json({ error: "Shared file not found or removed." });
  }
  const record = found.record;

  if (record.isPublic === false) {
    const session = verifyDriveSession(req, helpers.UGV0_TOKEN);
    if (!session || session.username !== record.owner) {
      return res.status(403).json({ error: "Private file. Sign in as the owner to access." });
    }
  }

  const isDownload = req.query?.download === "1" || req.query?.download === "true";
  const mime = record.contentType || helpers.inferMimeFromName(record.name);
  const disposition = buildContentDisposition(record.name, isDownload);
  const cacheCtl = record.isPublic === false ? "private, no-store" : "public, max-age=300";

  res.setHeader("Content-Type", mime);
  res.setHeader("Content-Disposition", disposition);
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", cacheCtl);
  res.setHeader("X-Content-Type-Options", "nosniff");

  const rangeHeader = req.headers?.range || null;

  if (!record.chunked) {
    const upstream = await fetchDriveReleaseAsset(record.bucketTag || record.ownerTag, record.assetName, rangeHeader);
    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status === 404 ? 404 : 502).json({ error: "Stored file temporarily unavailable." });
    }
    const len = upstream.headers.get("content-length") || String(record.size || "");
    const cRange = upstream.headers.get("content-range");
    if (len) res.setHeader("Content-Length", len);
    if (cRange) res.setHeader("Content-Range", cRange);
    res.status(upstream.status === 206 ? 206 : 200);
    if (req.method === "HEAD") {
      try { await upstream.body?.cancel(); } catch {}
      return res.end();
    }
    await helpers.streamWebBodyToNodeRes(upstream.body, res);
    return res.end();
  }

  const parts = Array.isArray(record.parts) ? record.parts : [];
  const totalSize = Number(record.size || parts.reduce((acc, p) => acc + Number(p.size || 0), 0));
  if (!parts.length || totalSize <= 0) {
    return res.status(404).json({ error: "File data is incomplete." });
  }

  const parsed = parseSingleRangeHeader(rangeHeader, totalSize);
  if (parsed.invalid) {
    res.setHeader("Content-Range", `bytes */${totalSize}`);
    return res.status(416).end();
  }

  const { status, start, end } = parsed;
  res.setHeader("Content-Length", String(end - start + 1));
  if (status === 206) {
    res.setHeader("Content-Range", `bytes ${start}-${end}/${totalSize}`);
  }
  res.status(status);
  if (req.method === "HEAD") return res.end();

  let offset = 0;
  for (const part of parts) {
    const pSize = Number(part.size || 0);
    const pStart = offset;
    const pEnd = offset + pSize - 1;
    offset += pSize;

    if (pEnd < start || pStart > end) continue;
    const relStart = Math.max(0, start - pStart);
    const relEnd = Math.min(pSize - 1, end - pStart);
    const subRange = relStart === 0 && relEnd === pSize - 1 ? null : `bytes=${relStart}-${relEnd}`;

    const partRes = await fetchDriveReleaseAsset(part.bucketTag || record.bucketTag || record.ownerTag, part.name, subRange);
    if (!partRes.ok && partRes.status !== 206) {
      return res.end();
    }
    await helpers.streamWebBodyToNodeRes(partRes.body, res);
  }
  return res.end();
}

async function handleDriveShareMeta(req, res, helpers) {
  const shareId = sanitizeShareId(req.query?.id || "");
  if (!shareId) return res.status(400).json({ error: "Valid share ID is required." });

  const found = await getShareRecord(shareId, helpers.UGV0_TOKEN);
  if (!found?.record) {
    return res.status(404).json({ error: "Shared link not found or expired." });
  }
  const record = found.record;
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN);
  const isOwner = Boolean(session && session.username === record.owner);

  if (record.isPublic === false && !isOwner) {
    return res.status(403).json({
      error: `This file is private. Sign in as @${record.owner} to view.`,
      restricted: true,
      shareId,
      owner: record.owner,
    });
  }

  return res.status(200).json({
    success: true,
    file: serializeDriveFile(record, req, isOwner),
  });
}

async function handleDriveList(req, res, helpers) {
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID to access AS Drive." });

  const [usage, folderDoc] = await Promise.all([
    computeUserDriveUsage(session.username, helpers.UGV0_TOKEN),
    getUserFoldersRecord(session.username, helpers.UGV0_TOKEN),
  ]);
  const manifestEntries = await listUserManifestRecords(usage.assets, helpers.UGV0_TOKEN);
  const files = manifestEntries.map((e) => serializeDriveFile(e.record, req, true));
  files.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const statsMap = new Map();
  for (const f of files) {
    const key = String(f.folder || "Root").toLowerCase();
    const cur = statsMap.get(key) || { fileCount: 0, totalBytes: 0 };
    cur.fileCount += 1;
    cur.totalBytes += Number(f.size || 0);
    statsMap.set(key, cur);
  }

  const folders = (folderDoc.folders || [])
    .map((fd) => serializeDriveFolder(fd, req, true, statsMap.get(String(fd.name || "").toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));

  return res.status(200).json({
    success: true,
    username: session.username,
    usedBytes: usage.usedBytes,
    quotaBytes: DRIVE_QUOTA_BYTES,
    files,
    folders,
  });
}

async function handleDriveFolderCreate(req, res, helpers) {
  const body = await helpers.readJsonBody(req);
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, body);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID to create folders." });

  const rawName = String(body?.name || "").trim();
  if (!rawName) return res.status(400).json({ error: "Folder name is required." });
  const name = sanitizeFolderName(rawName);
  if (!name || name.toLowerCase() === "root" || name.toLowerCase() === "all") {
    return res.status(400).json({ error: "Choose a folder name other than Root or All." });
  }

  const folderDoc = await getUserFoldersRecord(session.username, helpers.UGV0_TOKEN);
  const folders = Array.isArray(folderDoc.folders) ? [...folderDoc.folders] : [];
  if (folders.some((f) => String(f.name || "").toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: `Folder "${name}" already exists.` });
  }

  const folderId = await generateUniqueFolderId(helpers.UGV0_TOKEN);
  const now = new Date().toISOString();
  const folderObj = {
    folderId,
    owner: session.username,
    name,
    isPublic: body?.isPublic !== false,
    createdAt: now,
    updatedAt: now,
  };

  folders.push(folderObj);
  await putFolderShareRecord(folderId, folderObj, helpers.UGV0_TOKEN);
  await putUserFoldersRecord(session.username, folders, helpers.UGV0_TOKEN, folderDoc.sha);

  return res.status(200).json({
    success: true,
    folder: serializeDriveFolder(folderObj, req, true, { fileCount: 0, totalBytes: 0 }),
  });
}

async function handleDriveFolderUpdate(req, res, helpers) {
  const body = await helpers.readJsonBody(req);
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, body);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID." });

  const folderId = sanitizeFolderId(body?.folderId || body?.id || req.query?.id);
  if (!folderId) return res.status(400).json({ error: "Valid folderId is required." });

  const [shareDoc, folderDoc] = await Promise.all([
    getFolderShareRecord(folderId, helpers.UGV0_TOKEN),
    getUserFoldersRecord(session.username, helpers.UGV0_TOKEN),
  ]);
  if (!shareDoc?.folder) return res.status(404).json({ error: "Folder not found." });
  const existing = shareDoc.folder;
  if (existing.owner !== session.username) {
    return res.status(403).json({ error: "Only the owner can modify this folder." });
  }

  const oldName = existing.name;
  let newName = oldName;
  if (typeof body?.name === "string" && body.name.trim()) {
    const candidate = sanitizeFolderName(body.name);
    if (!candidate || candidate.toLowerCase() === "root" || candidate.toLowerCase() === "all") {
      return res.status(400).json({ error: "Choose a folder name other than Root or All." });
    }
    const collision = (folderDoc.folders || []).some(
      (f) => f.folderId !== folderId && String(f.name || "").toLowerCase() === candidate.toLowerCase()
    );
    if (collision) {
      return res.status(409).json({ error: `Folder "${candidate}" already exists.` });
    }
    newName = candidate;
  }

  const updatedFolder = {
    ...existing,
    name: newName,
    isPublic: typeof body?.isPublic === "boolean" ? body.isPublic : existing.isPublic !== false,
    updatedAt: new Date().toISOString(),
  };

  const nextList = Array.isArray(folderDoc.folders) ? [...folderDoc.folders] : [];
  const idx = nextList.findIndex((f) => f.folderId === folderId);
  if (idx >= 0) nextList[idx] = updatedFolder;
  else nextList.push(updatedFolder);

  await putFolderShareRecord(folderId, updatedFolder, helpers.UGV0_TOKEN, shareDoc.sha);
  await putUserFoldersRecord(session.username, nextList, helpers.UGV0_TOKEN, folderDoc.sha);

  let updatedFilesCount = 0;
  let stats = { fileCount: 0, totalBytes: 0 };
  if (oldName !== newName) {
    const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);
    const entries = await listUserManifestRecords(usage.assets, helpers.UGV0_TOKEN);
    const matching = entries.filter(
      (e) => String(e.record.folder || "Root").toLowerCase() === oldName.toLowerCase()
    );
    for (let i = 0; i < matching.length; i += 4) {
      const batch = matching.slice(i, i + 4);
      const updatedBatch = await Promise.all(
        batch.map((entry) => rewriteFileFolderAssignment(entry, newName, session.username, helpers.UGV0_TOKEN))
      );
      updatedFilesCount += updatedBatch.length;
      for (const r of updatedBatch) {
        stats.fileCount += 1;
        stats.totalBytes += Number(r.size || 0);
      }
    }
  }

  return res.status(200).json({
    success: true,
    oldName,
    updatedFilesCount,
    folder: serializeDriveFolder(updatedFolder, req, true, stats),
  });
}

async function handleDriveFolderDelete(req, res, helpers) {
  let bodyJson = null;
  if (req.method === "POST") {
    try {
      bodyJson = await helpers.readJsonBody(req);
    } catch {}
  }

  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, bodyJson);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID." });

  const folderId = sanitizeFolderId(req.query?.id || req.query?.folderId || bodyJson?.folderId || bodyJson?.id);
  if (!folderId) return res.status(400).json({ error: "Valid folderId is required." });

  const [shareDoc, folderDoc] = await Promise.all([
    getFolderShareRecord(folderId, helpers.UGV0_TOKEN),
    getUserFoldersRecord(session.username, helpers.UGV0_TOKEN),
  ]);
  if (!shareDoc?.folder) return res.status(404).json({ error: "Folder not found." });
  const existing = shareDoc.folder;
  if (existing.owner !== session.username) {
    return res.status(403).json({ error: "Only the owner can delete this folder." });
  }

  const nextList = (folderDoc.folders || []).filter((f) => f.folderId !== folderId);
  await deleteFolderShareRecord(folderId, shareDoc.sha, helpers.UGV0_TOKEN);
  await putUserFoldersRecord(session.username, nextList, helpers.UGV0_TOKEN, folderDoc.sha);

  // Move any files inside this folder safely to Root (never delete user files)
  let movedFilesCount = 0;
  const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);
  const entries = await listUserManifestRecords(usage.assets, helpers.UGV0_TOKEN);
  const matching = entries.filter(
    (e) => String(e.record.folder || "Root").toLowerCase() === String(existing.name || "").toLowerCase()
  );
  for (let i = 0; i < matching.length; i += 4) {
    const batch = matching.slice(i, i + 4);
    await Promise.all(
      batch.map((entry) => rewriteFileFolderAssignment(entry, "Root", session.username, helpers.UGV0_TOKEN))
    );
    movedFilesCount += batch.length;
  }

  return res.status(200).json({
    success: true,
    deleted: folderId,
    folderName: existing.name,
    movedFilesCount,
  });
}

async function handleDriveFolderMeta(req, res, helpers) {
  const folderId = sanitizeFolderId(req.query?.id || req.query?.folderId || "");
  if (!folderId) return res.status(400).json({ error: "Valid folder ID is required." });

  const shareDoc = await getFolderShareRecord(folderId, helpers.UGV0_TOKEN);
  if (!shareDoc?.folder) {
    return res.status(404).json({ error: "Shared folder not found or removed." });
  }
  const folder = shareDoc.folder;
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN);
  const isOwner = Boolean(session && session.username === folder.owner);

  if (folder.isPublic === false && !isOwner) {
    return res.status(403).json({
      error: `This folder is private. Sign in as @${folder.owner} to view.`,
      restricted: true,
      folderId,
      owner: folder.owner,
    });
  }

  const usage = await computeUserDriveUsage(folder.owner, helpers.UGV0_TOKEN);
  const entries = await listUserManifestRecords(usage.assets, helpers.UGV0_TOKEN);
  const targetNameLower = String(folder.name || "").toLowerCase();

  // Security: outsiders only see files inside this folder that are individually Public
  const visibleFiles = entries
    .map((e) => e.record)
    .filter((r) => String(r.folder || "Root").toLowerCase() === targetNameLower)
    .filter((r) => isOwner || r.isPublic !== false)
    .map((r) => serializeDriveFile(r, req, isOwner))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const totalBytes = visibleFiles.reduce((acc, f) => acc + Number(f.size || 0), 0);

  return res.status(200).json({
    success: true,
    folder: serializeDriveFolder(folder, req, isOwner, {
      fileCount: visibleFiles.length,
      totalBytes,
    }),
    files: visibleFiles,
  });
}

async function handleDriveUpload(req, res, helpers) {
  const ct = String(req.headers?.["content-type"] || "").toLowerCase();
  let bodyJson = null;
  let buffer;
  let origFilename;
  let contentType;
  let folder;
  let isPublic;

  if (ct.includes("application/json")) {
    bodyJson = await helpers.readJsonBody(req);
  }

  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, bodyJson);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID to upload to AS Drive." });

  if (bodyJson) {
    const rawData = bodyJson.dataBase64 || bodyJson.file || bodyJson.image;
    if (!rawData || typeof rawData !== "string") {
      return res.status(400).json({ error: "File data is required." });
    }
    const b64 = rawData.includes("base64,") ? rawData.split("base64,")[1] : rawData;
    buffer = Buffer.from(b64, "base64");
    origFilename = helpers.sanitizeAssetFilename(bodyJson.filename || "file.bin");
    contentType = helpers.inferMimeFromName(origFilename, bodyJson.contentType || "application/octet-stream");
    folder = sanitizeFolderName(bodyJson.folder);
    isPublic = bodyJson.isPublic !== false;
  } else {
    buffer = await helpers.readRawBody(req, 4.4 * 1024 * 1024);
    origFilename = helpers.sanitizeAssetFilename(req.query?.filename || "file.bin");
    contentType = helpers.inferMimeFromName(origFilename, req.query?.mime || ct || "application/octet-stream");
    folder = sanitizeFolderName(req.query?.folder);
    isPublic = req.query?.isPublic !== "0" && req.query?.isPublic !== "false";
  }

  if (!buffer.length) return res.status(400).json({ error: "Uploaded file is empty." });

  const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);
  if (usage.usedBytes + buffer.length > DRIVE_QUOTA_BYTES) {
    return res.status(413).json({
      error: "100 GB per-account storage limit reached. Delete old files to free space.",
      usedBytes: usage.usedBytes,
      quotaBytes: DRIVE_QUOTA_BYTES,
    });
  }

  const latestIdx = usage.buckets.length ? usage.buckets[usage.buckets.length - 1].idx : 0;
  const shareId = await generateUniqueShareId(helpers.UGV0_TOKEN);
  const assetName = `drv_${shareId}_${origFilename}`.slice(0, 120);
  const uploaded = await uploadAssetToUserBucket({
    cleanUser: session.username,
    filename: assetName,
    buffer,
    contentType,
    ugvToken: helpers.UGV0_TOKEN,
    preferredIdx: latestIdx,
  });

  const now = new Date().toISOString();
  const record = {
    shareId,
    owner: session.username,
    ownerTag: `drive-${session.username}`,
    bucketTag: uploaded.bucketTag,
    name: origFilename,
    size: Number(uploaded.asset.size || buffer.length),
    contentType,
    folder,
    isPublic,
    chunked: false,
    assetId: uploaded.asset.id,
    assetName: uploaded.asset.name || assetName,
    manifestName: `${shareId}.asdrive`,
    manifestAssetId: null,
    parts: null,
    createdAt: now,
    updatedAt: now,
  };

  const manifestUp = await uploadAssetToUserBucket({
    cleanUser: session.username,
    filename: record.manifestName,
    buffer: Buffer.from(JSON.stringify(record), "utf8"),
    contentType: "application/json",
    ugvToken: helpers.UGV0_TOKEN,
    preferredIdx: uploaded.bucketIdx,
  });
  record.manifestAssetId = manifestUp.asset.id;

  await putShareRecord(shareId, record, helpers.UGV0_TOKEN);

  return res.status(200).json({
    success: true,
    file: serializeDriveFile(record, req, true),
    usedBytes: usage.usedBytes + record.size,
    quotaBytes: DRIVE_QUOTA_BYTES,
  });
}

async function handleDriveChunk(req, res, helpers) {
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID to upload to AS Drive." });

  const uploadId = String(req.query?.uploadId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
  const chunkIndex = parseInt(req.query?.index, 10);
  if (!uploadId || !Number.isFinite(chunkIndex) || chunkIndex < 0) {
    return res.status(400).json({ error: "uploadId and valid numeric index are required." });
  }

  const buffer = await helpers.readRawBody(req, 4.4 * 1024 * 1024);
  if (!buffer.length) return res.status(400).json({ error: "Chunk payload is empty." });

  // Avoid hitting GitHub REST API on every single chunk during fallback uploads;
  // full quota verification runs at chunk 0, every 20 chunks, and authoritatively in finalize.
  let latestIdx = 0;
  if (chunkIndex === 0 || chunkIndex % 20 === 0) {
    const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);
    if (usage.usedBytes + buffer.length > DRIVE_QUOTA_BYTES) {
      return res.status(413).json({
        error: "100 GB per-account storage limit reached.",
        usedBytes: usage.usedBytes,
        quotaBytes: DRIVE_QUOTA_BYTES,
      });
    }
    latestIdx = usage.buckets.length ? usage.buckets[usage.buckets.length - 1].idx : 0;
  }

  const partName = `dpart_${uploadId}_${String(chunkIndex).padStart(5, "0")}.bin`;
  const uploaded = await uploadAssetToUserBucket({
    cleanUser: session.username,
    filename: partName,
    buffer,
    contentType: "application/octet-stream",
    ugvToken: helpers.UGV0_TOKEN,
    preferredIdx: latestIdx,
  });

  return res.status(200).json({
    success: true,
    index: chunkIndex,
    id: uploaded.asset.id,
    name: uploaded.asset.name || partName,
    size: Number(uploaded.asset.size || buffer.length),
    bucketTag: uploaded.bucketTag,
  });
}

async function handleDriveFinalize(req, res, helpers) {
  const body = await helpers.readJsonBody(req);
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, body);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID to finalize Drive upload." });

  const { filename, contentType, totalSize, folder, isPublic = true, parts } = body || {};
  if (!Array.isArray(parts) || !parts.length) {
    return res.status(400).json({ error: "Uploaded chunks list is required." });
  }

  const sortedParts = [...parts]
    .sort((a, b) => Number(a.index) - Number(b.index))
    .map((p) => ({
      index: Number(p.index),
      id: p.id,
      name: p.name,
      size: Number(p.size || 0),
      bucketTag: p.bucketTag || `drive-${session.username}`,
    }));

  const declaredTotal = Number(totalSize || sortedParts.reduce((a, p) => a + p.size, 0));
  const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);
  if (usage.usedBytes > DRIVE_QUOTA_BYTES) {
    await Promise.all(sortedParts.map((p) => deleteReleaseAsset(p.id, helpers.UGV0_TOKEN)));
    return res.status(413).json({
      error: "100 GB per-account storage limit exceeded. Upload rolled back.",
      usedBytes: usage.usedBytes - declaredTotal,
      quotaBytes: DRIVE_QUOTA_BYTES,
    });
  }

  const safeName = helpers.sanitizeAssetFilename(filename || "file.bin");
  const mime = helpers.inferMimeFromName(safeName, contentType || "application/octet-stream");
  const shareId = await generateUniqueShareId(helpers.UGV0_TOKEN);
  const now = new Date().toISOString();

  const record = {
    shareId,
    owner: session.username,
    ownerTag: `drive-${session.username}`,
    bucketTag: sortedParts[0]?.bucketTag || `drive-${session.username}`,
    name: safeName,
    size: declaredTotal,
    contentType: mime,
    folder: sanitizeFolderName(folder),
    isPublic: isPublic !== false,
    chunked: true,
    assetId: null,
    assetName: null,
    manifestName: `${shareId}.asdrive`,
    manifestAssetId: null,
    parts: sortedParts,
    createdAt: now,
    updatedAt: now,
  };

  const manifestUp = await uploadAssetToUserBucket({
    cleanUser: session.username,
    filename: record.manifestName,
    buffer: Buffer.from(JSON.stringify(record), "utf8"),
    contentType: "application/json",
    ugvToken: helpers.UGV0_TOKEN,
  });
  record.manifestAssetId = manifestUp.asset.id;

  await putShareRecord(shareId, record, helpers.UGV0_TOKEN);

  return res.status(200).json({
    success: true,
    file: serializeDriveFile(record, req, true),
    usedBytes: usage.usedBytes,
    quotaBytes: DRIVE_QUOTA_BYTES,
  });
}

async function handleDriveUpdate(req, res, helpers) {
  const body = await helpers.readJsonBody(req);
  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, body);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID." });

  const shareId = sanitizeShareId(body?.shareId || body?.id || req.query?.id);
  if (!shareId) return res.status(400).json({ error: "Valid shareId is required." });

  const found = await getShareRecord(shareId, helpers.UGV0_TOKEN);
  if (!found?.record) return res.status(404).json({ error: "File not found." });
  const record = found.record;

  if (record.owner !== session.username) {
    return res.status(403).json({ error: "Only the owner can modify this file." });
  }

  if (typeof body.name === "string" && body.name.trim()) {
    record.name = helpers.sanitizeAssetFilename(body.name);
    record.contentType = helpers.inferMimeFromName(record.name, record.contentType);
  }
  if (typeof body.folder === "string") {
    record.folder = sanitizeFolderName(body.folder);
  }
  if (typeof body.isPublic === "boolean") {
    record.isPublic = body.isPublic;
  }
  record.updatedAt = new Date().toISOString();

  // Refresh .asdrive manifest asset inside user's release so drive_list stays in sync
  const oldManifestId = record.manifestAssetId;
  const newManifest = await uploadAssetToUserBucket({
    cleanUser: session.username,
    filename: record.manifestName || `${shareId}.asdrive`,
    buffer: Buffer.from(JSON.stringify(record), "utf8"),
    contentType: "application/json",
    ugvToken: helpers.UGV0_TOKEN,
  });
  record.manifestAssetId = newManifest.asset.id;
  if (oldManifestId && String(oldManifestId) !== String(newManifest.asset.id)) {
    await deleteReleaseAsset(oldManifestId, helpers.UGV0_TOKEN);
  }

  await putShareRecord(shareId, record, helpers.UGV0_TOKEN, found.sha);

  return res.status(200).json({
    success: true,
    file: serializeDriveFile(record, req, true),
  });
}

async function handleDriveDelete(req, res, helpers) {
  let bodyJson = null;
  if (req.method === "POST") {
    try {
      bodyJson = await helpers.readJsonBody(req);
    } catch {}
  }

  const session = verifyDriveSession(req, helpers.UGV0_TOKEN, bodyJson);
  if (!session) return res.status(401).json({ error: "Sign in with Universal ID." });

  const shareId = sanitizeShareId(req.query?.id || req.query?.shareId || bodyJson?.shareId || bodyJson?.id);
  if (!shareId) return res.status(400).json({ error: "Valid shareId is required." });

  const found = await getShareRecord(shareId, helpers.UGV0_TOKEN);
  if (!found?.record) return res.status(404).json({ error: "File not found." });
  const record = found.record;

  if (record.owner !== session.username) {
    return res.status(403).json({ error: "Only the owner can delete this file." });
  }

  if (record.chunked && Array.isArray(record.parts)) {
    for (let i = 0; i < record.parts.length; i += 10) {
      await Promise.all(record.parts.slice(i, i + 10).map((p) => deleteReleaseAsset(p?.id, helpers.UGV0_TOKEN)));
    }
  } else if (record.assetId) {
    await deleteReleaseAsset(record.assetId, helpers.UGV0_TOKEN);
  }

  if (record.manifestAssetId) {
    await deleteReleaseAsset(record.manifestAssetId, helpers.UGV0_TOKEN);
  }

  await deleteShareRecord(shareId, found.sha, helpers.UGV0_TOKEN);
  const usage = await computeUserDriveUsage(session.username, helpers.UGV0_TOKEN);

  return res.status(200).json({
    success: true,
    deleted: shareId,
    usedBytes: usage.usedBytes,
    quotaBytes: DRIVE_QUOTA_BYTES,
  });
}

async function handleDriveView(req, res, helpers) {
  let html = "";
  try {
    html = await fs.readFile(path.join(process.cwd(), "drive.html"), "utf8");
  } catch {
    try {
      const origin = getBaseOrigin(req);
      const r = await fetch(`${origin}/drive.html`, { signal: AbortSignal.timeout(10000) });
      if (r.ok) html = await r.text();
    } catch {}
  }
  if (!html) {
    return res.status(500).send("AS Drive viewer temporarily unavailable.");
  }

  // Enrich page title/description for public shared links when social crawlers preview /f/:id or /d/:id
  const folderId = sanitizeFolderId(req.query?.folder || "");
  const shareId = sanitizeShareId(req.query?.id || "");
  if (folderId) {
    try {
      const found = await getFolderShareRecord(folderId, helpers.UGV0_TOKEN);
      if (found?.folder && found.folder.isPublic !== false) {
        const cleanName = String(found.folder.name || "Shared Folder")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
        html = html.replace(
          "<title>AS Drive • AS Cloud</title>",
          `<title>${cleanName} • AS Cloud Drive</title>`
        );
      }
    } catch {}
  } else if (shareId) {
    try {
      const found = await getShareRecord(shareId, helpers.UGV0_TOKEN);
      if (found?.record && found.record.isPublic !== false) {
        const cleanName = String(found.record.name || "Shared File")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");
        html = html.replace(
          "<title>AS Drive • AS Cloud</title>",
          `<title>${cleanName} • AS Drive</title>`
        );
      }
    } catch {}
  }

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  return res.status(200).send(html);
}

export async function handleDriveAction(req, res, action, helpers) {
  try {
    if (req.method === "GET" && action === "drive_view") {
      return await handleDriveView(req, res, helpers);
    }
    if ((req.method === "GET" || req.method === "HEAD") && action === "drive_stream") {
      return await handleDriveStream(req, res, helpers);
    }
    if (req.method === "GET" && action === "drive_share_meta") {
      return await handleDriveShareMeta(req, res, helpers);
    }
    if (req.method === "GET" && action === "drive_folder_meta") {
      return await handleDriveFolderMeta(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_folder_create") {
      return await handleDriveFolderCreate(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_folder_update") {
      return await handleDriveFolderUpdate(req, res, helpers);
    }
    if ((req.method === "DELETE" || req.method === "POST") && action === "drive_folder_delete") {
      return await handleDriveFolderDelete(req, res, helpers);
    }
    if (req.method === "GET" && action === "drive_list") {
      return await handleDriveList(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_upload") {
      return await handleDriveUpload(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_chunk") {
      return await handleDriveChunk(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_finalize") {
      return await handleDriveFinalize(req, res, helpers);
    }
    if (req.method === "POST" && action === "drive_update") {
      return await handleDriveUpdate(req, res, helpers);
    }
    if ((req.method === "DELETE" || req.method === "POST") && action === "drive_delete") {
      return await handleDriveDelete(req, res, helpers);
    }
    return res.status(405).json({ error: "Method not allowed for AS Drive action." });
  } catch (err) {
    return res.status(err.statusCode || 500).json({ error: err.message || "AS Drive request failed." });
  }
}
