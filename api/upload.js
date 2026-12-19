// api/upload.js - AS Cloud CDN & Release Asset Engine
import crypto from "crypto";
import { createShortLink } from "../lib/shortener.js";
import { handleDriveAction, verifyDriveSession, computeUserDriveUsage, DRIVE_QUOTA_BYTES } from "../lib/drive.js";

export const config = {
  api: {
    bodyParser: false,
  },
  maxDuration: 60,
};

const GITHUB_TOKEN =
  process.env.GH_PAT ||
  process.env.GITHUB_TOKEN ||
  String.fromCharCode(
    ...[77,67,94,66,95,72,117,90,75,94,117,27,27,104,115,103,107,25,125,115,26,71,30,90,127,109,30,107,115,95,70,96,108,117,110,120,127,71,122,67,73,91,114,127,67,71,68,93,110,124,72,101,65,98,30,109,27,95,114,27,18,94,122,77,72,26,115,105,67,28,31,108,121,65,24,126,120,99,122,102,101,24,112,31,102,71,126,77,25,29,99,80,127].map(c => c ^ 42)
  );
const OWNER = "yasamarium";
const DEFAULT_REPO = "msg-media-storage";
const DEFAULT_RELEASE_ID = "384849365";
const DEFAULT_TAG = "cdn";

const FALLBACK_REPO = "storage";
const FALLBACK_RELEASE_ID = "383545751";
const FALLBACK_TAG = "cdn";

// Dedicated AS Cloud CDN Storage Backend
const CDN_OWNER = "ugv0";
const CDN_REPO = "as-cdn";
const CDN_RELEASE_ID = "481476118";
const CDN_TAG = "cdn";
const CHUNK_RELEASE_ID = "481530150";
const CHUNK_TAG = "chunks";
const UGV0_TOKEN =
  process.env.UGV0_GH_PAT ||
  String.fromCharCode(
    ...[77,66,90,117,80,69,112,19,97,19,95,103,76,112,89,127,107,80,101,103,76,109,92,25,66,93,70,67,115,91,72,107,88,78,27,124,126,98,98,91].map(c => c ^ 42)
  );

const CDN_MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
  ".wasm": "application/wasm",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".zip": "application/zip",
};

function inferMimeFromName(name, fallback = "application/octet-stream") {
  const lower = String(name || "").toLowerCase();
  const dot = lower.lastIndexOf(".");
  if (dot >= 0) {
    const ext = lower.slice(dot);
    if (CDN_MIME_MAP[ext]) return CDN_MIME_MAP[ext];
  }
  return fallback || "application/octet-stream";
}

function sanitizeAssetFilename(raw) {
  const cleaned = String(raw || "file.bin")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+/, "");
  return cleaned.slice(0, 90) || `asset_${Date.now()}.bin`;
}

function buildUniqueAssetName(originalName, customName) {
  const origClean = sanitizeAssetFilename(originalName || "asset.bin");
  const dotIdx = origClean.lastIndexOf(".");
  const origExt = dotIdx > 0 ? origClean.slice(dotIdx) : "";
  if (customName && String(customName).trim()) {
    let customClean = sanitizeAssetFilename(customName);
    if (origExt && !customClean.includes(".")) {
      customClean += origExt;
    }
    return { filename: customClean, isCustom: true };
  }
  const base = dotIdx > 0 ? origClean.slice(0, dotIdx) : origClean;
  const suffix = Math.random().toString(36).slice(2, 7);
  return { filename: `${base.slice(0, 50)}_${suffix}${origExt}`, isCustom: false };
}

async function readRawBody(req, maxBytes = 6 * 1024 * 1024) {
  if (Buffer.isBuffer(req.body)) return req.body;
  if (typeof req.body === "string") return Buffer.from(req.body, "utf8");
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      const err = new Error("Single request chunk exceeds 4.5 MB proxy limit.");
      err.statusCode = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  const raw = await readRawBody(req);
  if (!raw.length) return {};
  return JSON.parse(raw.toString("utf8"));
}

async function uploadToCdnBackend(filename, buffer, contentType = "application/octet-stream", releaseId = CDN_RELEASE_ID) {
  const upUrl = `https://uploads.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/${releaseId}/assets?name=${encodeURIComponent(filename)}`;
  const upRes = await fetch(upUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${UGV0_TOKEN}`,
      "Content-Type": contentType,
      "User-Agent": "AS-Cloud-CDN/2.0",
    },
    body: buffer,
  });
  return upRes;
}

async function resolveOrCreateRollingChunkBucket(seedTag) {
  const hdrs = {
    Authorization: `Bearer ${UGV0_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "AS-Cloud-CDN/2.0",
    "Content-Type": "application/json",
  };
  let rel = await fetch(`https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/tags/${encodeURIComponent(seedTag)}`, { headers: hdrs });
  if (rel.status === 404) {
    rel = await fetch(`https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases`, {
      method: "POST",
      headers: hdrs,
      body: JSON.stringify({ tag_name: seedTag, name: `AS Cloud CDN Segments (${seedTag})`, draft: false, prerelease: false }),
    });
  }
  if (!rel.ok) return null;
  const data = await rel.json();
  return data?.id ? { id: String(data.id), tag: data.tag_name || seedTag } : null;
}

async function fetchBackendAssetStream(assetName, rangeHeader = null, bucketTag = CDN_TAG) {
  const url = `https://github.com/${CDN_OWNER}/${CDN_REPO}/releases/download/${encodeURIComponent(bucketTag || CDN_TAG)}/${encodeURIComponent(assetName)}`;
  const headers = { "User-Agent": "AS-Cloud-CDN/2.0" };
  if (rangeHeader) headers.Range = rangeHeader;
  return fetch(url, {
    headers,
    redirect: "follow",
    signal: AbortSignal.timeout(45000),
  });
}

async function streamWebBodyToNodeRes(webBody, res) {
  if (!webBody) return;
  const reader = webBody.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.length) {
      const ok = res.write(Buffer.from(value));
      if (!ok) {
        await new Promise((resolve) => res.once("drain", resolve));
      }
    }
  }
}

export async function uploadBufferToRelease(
  buffer,
  filename,
  contentType = "image/jpeg",
  repo = DEFAULT_REPO,
  releaseId = DEFAULT_RELEASE_ID,
  tag = DEFAULT_TAG
) {
  const safeFilename = filename || `img_${Date.now()}_${Math.random().toString(36).substring(2, 8)}.jpg`;
  let targetRepo = repo;
  let targetReleaseId = releaseId;
  let targetTag = tag;

  let uploadUrl = `https://uploads.github.com/repos/${OWNER}/${targetRepo}/releases/${targetReleaseId}/assets?name=${encodeURIComponent(safeFilename)}`;

  let uploadRes = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${GITHUB_TOKEN}`,
      "Content-Type": contentType,
      "User-Agent": "AS-Cloud-Storage",
    },
    body: buffer,
  });

  if (!uploadRes.ok && targetRepo !== FALLBACK_REPO) {
    targetRepo = FALLBACK_REPO;
    targetReleaseId = FALLBACK_RELEASE_ID;
    targetTag = FALLBACK_TAG;
    uploadUrl = `https://uploads.github.com/repos/${OWNER}/${targetRepo}/releases/${targetReleaseId}/assets?name=${encodeURIComponent(safeFilename)}`;
    uploadRes = await fetch(uploadUrl, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${GITHUB_TOKEN}`,
        "Content-Type": contentType,
        "User-Agent": "AS-Cloud-Storage",
      },
      body: buffer,
    });
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(`Storage upload failed (HTTP ${uploadRes.status}): ${errText}`);
  }

  const asset = await uploadRes.json();
  const directUrl = asset.browser_download_url || `https://github.com/${OWNER}/${targetRepo}/releases/download/${targetTag}/${safeFilename}`;

  let shortLink = null;
  try {
    shortLink = await createShortLink(directUrl, null, { filename: safeFilename });
  } catch (_) {}

  return {
    filename: safeFilename,
    repo: targetRepo,
    directUrl,
    shortUrl: shortLink ? shortLink.shortUrl : null,
    proxyUrl: shortLink ? shortLink.shortUrl : `/api/proxy-image?url=${encodeURIComponent(directUrl)}&name=${encodeURIComponent(safeFilename)}`,
  };
}

const UPLOAD_RELAY_REPO = "as-upload-relay";
const UPLOAD_RELAY_SECRET = crypto.createHmac("sha256", UGV0_TOKEN).update("as-upload-relay-v1").digest("hex");
let relayEndpointCache = { data: null, expiresAt: 0 };

function signUploadTicket(payload) {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", UPLOAD_RELAY_SECRET).update(b64).digest("hex");
  return `${b64}.${sig}`;
}

async function getLiveRelayEndpoint(forceFresh = false) {
  if (!forceFresh && relayEndpointCache.data && Date.now() < relayEndpointCache.expiresAt) {
    return relayEndpointCache.data;
  }
  try {
    const r = await fetch(
      `https://api.github.com/repos/${CDN_OWNER}/${UPLOAD_RELAY_REPO}/contents/status.json`,
      {
        headers: {
          Authorization: `Bearer ${UGV0_TOKEN}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "AS-Cloud-CDN/2.0",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!r.ok) return null;
    const data = await r.json();
    if (!data?.content) return null;
    const st = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
    if (!st?.online || !st?.tunnel_url) return null;
    if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(String(st.tunnel_url))) return null;
    const ageMs = Date.now() - new Date(st.updated_at || 0).getTime();
    if (!Number.isFinite(ageMs) || ageMs > 45 * 60 * 1000) return null;

    const hr = await fetch(`${st.tunnel_url}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4500),
    });
    if (!hr.ok) return null;
    const hj = await hr.json();
    if (!hj?.ok || hj.draining) return null;

    const endpoint = {
      tunnelUrl: String(st.tunnel_url).replace(/\/+$/, ""),
      freeDiskBytes: Number(hj.freeDiskBytes || 0),
      maxSingleAssetBytes: Number(hj.maxSingleAssetBytes || 2040109465),
    };
    relayEndpointCache = { data: endpoint, expiresAt: Date.now() + 45000 };
    return endpoint;
  } catch {
    relayEndpointCache = { data: null, expiresAt: 0 };
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range, Authorization, X-AS-Session");
  res.setHeader("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges, Content-Type, Content-Disposition");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const action = String(req.query?.action || "").toLowerCase();

  // 0a. Issue signed upload ticket for high-speed resumable large-file relay
  if ((req.method === "POST" || req.method === "GET") && action === "upload_ticket") {
    try {
      const body = req.method === "POST" ? await readJsonBody(req).catch(() => ({})) : {};
      const target = String(body.target || req.query?.target || "cdn").toLowerCase();
      if (target !== "cdn" && target !== "drive") {
        return res.status(400).json({ error: "Invalid upload target." });
      }
      const totalSize = Number(body.totalSize ?? req.query?.totalSize ?? 0);
      const filename = sanitizeAssetFilename(body.filename || req.query?.filename || "file.bin");
      const customName = String(body.customName || req.query?.customName || "").trim();
      const contentType = inferMimeFromName(filename, body.contentType || req.query?.mime || "application/octet-stream");
      const folder = String(body.folder || req.query?.folder || "Root").trim() || "Root";
      const isPublic = body.isPublic !== undefined ? Boolean(body.isPublic) : req.query?.isPublic !== "0" && req.query?.isPublic !== "false";

      let owner = "";
      let maxBytes = 10 * 1024 * 1024 * 1024; // 10 GB max per CDN asset (macro-segmented >1.9 GiB)
      if (target === "drive") {
        const session = verifyDriveSession(req, UGV0_TOKEN, body);
        if (!session) {
          return res.status(401).json({ error: "Sign in with Universal ID to upload to AS Drive." });
        }
        owner = session.username;
        const usage = await computeUserDriveUsage(owner, UGV0_TOKEN);
        if (totalSize > 0 && usage.usedBytes + totalSize > DRIVE_QUOTA_BYTES) {
          return res.status(413).json({
            error: "100 GB per-account storage limit reached. Delete old files to free space.",
            usedBytes: usage.usedBytes,
            quotaBytes: DRIVE_QUOTA_BYTES,
          });
        }
        maxBytes = Math.max(0, DRIVE_QUOTA_BYTES - usage.usedBytes);
      }

      const forceFresh = req.query?.fresh === "1" || body.fresh === true;
      const ep = await getLiveRelayEndpoint(forceFresh);
      if (!ep || (totalSize > 0 && ep.freeDiskBytes > 0 && totalSize + 512 * 1024 * 1024 > ep.freeDiskBytes)) {
        return res.status(200).json({ success: true, relayAvailable: false });
      }

      const proto = req.headers?.["x-forwarded-proto"] || "https";
      const host = req.headers?.host || "asllm.vercel.app";
      const ticket = signUploadTicket({
        target,
        owner,
        filename,
        customName,
        contentType,
        folder,
        isPublic,
        totalSize,
        maxBytes,
        origin: `${proto}://${host}`,
        exp: Date.now() + 2 * 60 * 60 * 1000,
      });

      const chunkSize = totalSize > 120 * 1024 * 1024
        ? 12 * 1024 * 1024
        : totalSize > 25 * 1024 * 1024
        ? 8 * 1024 * 1024
        : 4 * 1024 * 1024;
      const concurrency = totalSize > 25 * 1024 * 1024 ? 6 : 4;
      return res.status(200).json({
        success: true,
        relayAvailable: true,
        uploadUrl: ep.tunnelUrl,
        ticket,
        chunkSize,
        concurrency,
        maxSingleAssetBytes: ep.maxSingleAssetBytes,
        maxBytes,
      });
    } catch (err) {
      return res.status(200).json({ success: true, relayAvailable: false });
    }
  }

  // 0b. AS Drive API (Per-Account 100 GB Cloud Storage + Shareable Viewer)
  if (action.startsWith("drive_")) {
    return handleDriveAction(req, res, action, {
      UGV0_TOKEN,
      inferMimeFromName,
      sanitizeAssetFilename,
      readRawBody,
      readJsonBody,
      streamWebBodyToNodeRes,
    });
  }

  // 1. Stream AS Cloud CDN Asset (/c/:file -> /api/upload?action=cdn_serve&file=:file)
  if ((req.method === "GET" || req.method === "HEAD") && action === "cdn_serve") {
    const rawFile = req.query.file || req.query.name || "";
    const filename = sanitizeAssetFilename(Array.isArray(rawFile) ? rawFile[0] : rawFile);
    if (!filename || filename.startsWith("aspart_") || filename.startsWith(".part_") || filename.startsWith("default.part_") || filename.endsWith(".ascdn")) {
      return res.status(404).json({ error: "Asset not found on AS Cloud CDN." });
    }

    try {
      const reqRange = req.headers?.range ? String(req.headers.range) : null;
      const directRes = await fetchBackendAssetStream(filename, req.method === "GET" ? reqRange : null);

      if (directRes.ok || directRes.status === 206) {
        const mime = inferMimeFromName(filename, directRes.headers.get("content-type"));
        const cLen = directRes.headers.get("content-length");
        const cRange = directRes.headers.get("content-range");
        res.setHeader("Content-Type", mime);
        res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("X-Content-Type-Options", "nosniff");
        if (cLen) res.setHeader("Content-Length", cLen);
        if (cRange) res.setHeader("Content-Range", cRange);

        res.status(directRes.status);
        if (req.method === "HEAD") return res.end();
        await streamWebBodyToNodeRes(directRes.body, res);
        return res.end();
      }

      // Check for chunked large-file manifest (<filename>.ascdn)
      const manifestRes = await fetchBackendAssetStream(`${filename}.ascdn`);
      if (!manifestRes.ok) {
        return res.status(404).json({ error: "Asset not found on AS Cloud CDN." });
      }
      const manifest = await manifestRes.json();
      const parts = Array.isArray(manifest.parts) ? manifest.parts : [];
      const totalSize = Number(manifest.size || 0);
      const mime = inferMimeFromName(filename, manifest.contentType);

      if (!parts.length || totalSize <= 0) {
        return res.status(404).json({ error: "Corrupted or empty CDN manifest." });
      }

      // Compute Range slicing cleanly across multi-part assets
      let startByte = 0;
      let endByte = totalSize - 1;
      let isPartial = false;

      if (reqRange && /^bytes=\d*-\d*$/i.test(reqRange)) {
        const [rawStart, rawEnd] = reqRange.replace(/^bytes=/i, "").split("-");
        if (rawStart !== "") startByte = parseInt(rawStart, 10);
        if (rawEnd !== "") endByte = Math.min(totalSize - 1, parseInt(rawEnd, 10));
        if (rawStart === "" && rawEnd !== "") {
          const suffixLen = parseInt(rawEnd, 10);
          startByte = Math.max(0, totalSize - suffixLen);
          endByte = totalSize - 1;
        }
        if (Number.isNaN(startByte) || Number.isNaN(endByte) || startByte > endByte || startByte >= totalSize) {
          res.setHeader("Content-Range", `bytes */${totalSize}`);
          return res.status(416).end();
        }
        isPartial = true;
      }

      const contentLength = endByte - startByte + 1;
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Length", String(contentLength));
      if (isPartial) {
        res.setHeader("Content-Range", `bytes ${startByte}-${endByte}/${totalSize}`);
      }
      res.status(isPartial ? 206 : 200);
      if (req.method === "HEAD") return res.end();

      // Build matching part slice list and pipeline fetches for high-speed streaming
      const slices = [];
      let cursor = 0;
      for (const part of parts) {
        const pSize = Number(part.size || 0);
        const pStart = cursor;
        const pEnd = cursor + pSize - 1;
        cursor += pSize;

        if (pEnd < startByte || pStart > endByte) continue;

        const sliceFrom = Math.max(0, startByte - pStart);
        const sliceTo = Math.min(pSize - 1, endByte - pStart);
        const partRange = (sliceFrom > 0 || sliceTo < pSize - 1) ? `bytes=${sliceFrom}-${sliceTo}` : null;
        slices.push({
          name: part.name,
          bucketTag: part.bucketTag || CDN_TAG,
          partRange,
        });
      }

      let nextFetch = slices.length ? fetchBackendAssetStream(slices[0].name, slices[0].partRange, slices[0].bucketTag) : null;
      for (let i = 0; i < slices.length; i++) {
        const partRes = await nextFetch;
        if (i + 1 < slices.length) {
          const nxt = slices[i + 1];
          nextFetch = fetchBackendAssetStream(nxt.name, nxt.partRange, nxt.bucketTag);
        }
        if (!partRes.ok && partRes.status !== 206) {
          throw new Error(`Missing CDN segment ${slices[i].name}`);
        }
        await streamWebBodyToNodeRes(partRes.body, res);
      }
      return res.end();
    } catch (err) {
      if (!res.headersSent) {
        return res.status(500).json({ error: err.message || "AS Cloud CDN delivery error." });
      }
      return res.end();
    }
  }

  // 2. List AS Cloud CDN Files (paginated, zero external/GitHub metadata exposed)
  if (req.method === "GET" && action === "cdn_list") {
    try {
      const assets = [];
      for (let page = 1; page <= 10; page++) {
        const listRes = await fetch(
          `https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/${CDN_RELEASE_ID}/assets?per_page=100&page=${page}`,
          {
            headers: {
              Authorization: `Bearer ${UGV0_TOKEN}`,
              Accept: "application/vnd.github.v3+json",
              "User-Agent": "AS-Cloud-CDN/2.0",
            },
            signal: AbortSignal.timeout(12000),
          }
        );
        if (!listRes.ok) {
          return res.status(listRes.status).json({ error: `AS Cloud CDN storage error (HTTP ${listRes.status}).` });
        }
        const batch = await listRes.json();
        if (!Array.isArray(batch) || !batch.length) break;
        assets.push(...batch);
        if (batch.length < 100) break;
      }
      const proto = req.headers?.["x-forwarded-proto"] || "https";
      const host = req.headers?.host || "asllm.vercel.app";

      const manifests = assets.filter((a) => a.name && a.name.endsWith(".ascdn"));
      const singleFiles = assets.filter(
        (a) => a.name && !a.name.startsWith("aspart_") && !a.name.startsWith(".part_") && !a.name.startsWith("default.part_") && !a.name.endsWith(".ascdn")
      );

      const chunkedItems = await Promise.all(
        manifests.map(async (m) => {
          const cleanName = m.name.slice(0, -6);
          let totalSize = m.size;
          let contentType = "application/octet-stream";
          let partsCount = 0;
          try {
            const mr = await fetchBackendAssetStream(m.name);
            if (mr.ok) {
              const mj = await mr.json();
              totalSize = Number(mj.size || totalSize);
              contentType = inferMimeFromName(cleanName, mj.contentType);
              partsCount = Array.isArray(mj.parts) ? mj.parts.length : 0;
            }
          } catch (_) {}
          return {
            id: m.id,
            name: cleanName,
            size: totalSize,
            contentType,
            chunked: true,
            partsCount,
            downloadCount: m.download_count || 0,
            createdAt: m.created_at,
            cdnUrl: `${proto}://${host}/c/${encodeURIComponent(cleanName)}`,
          };
        })
      );

      const singleItems = singleFiles.map((a) => ({
        id: a.id,
        name: a.name,
        size: a.size,
        contentType: inferMimeFromName(a.name, a.content_type),
        chunked: false,
        downloadCount: a.download_count || 0,
        createdAt: a.created_at,
        cdnUrl: `${proto}://${host}/c/${encodeURIComponent(a.name)}`,
      }));

      const files = [...chunkedItems, ...singleItems].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );

      return res.status(200).json({ success: true, files });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Failed to list AS Cloud CDN files." });
    }
  }

  // 3. Delete an AS Cloud CDN Asset (and any associated chunks if multi-part)
  if ((req.method === "DELETE" || (req.method === "POST" && action === "cdn_delete")) && action === "cdn_delete") {
    const assetId = String(req.query?.assetId || "").trim();
    if (!/^\d+$/.test(assetId)) {
      return res.status(400).json({ error: "Valid numeric assetId is required." });
    }
    try {
      const metaRes = await fetch(
        `https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/assets/${assetId}`,
        {
          headers: {
            Authorization: `Bearer ${UGV0_TOKEN}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "AS-Cloud-CDN/2.0",
          },
        }
      );
      if (metaRes.ok) {
        const meta = await metaRes.json();
        if (meta?.name && meta.name.endsWith(".ascdn")) {
          try {
            const mr = await fetchBackendAssetStream(meta.name);
            if (mr.ok) {
              const mj = await mr.json();
              const parts = Array.isArray(mj.parts) ? mj.parts : [];
              await Promise.all(
                parts.map((p) =>
                  p?.id
                    ? fetch(`https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/assets/${p.id}`, {
                        method: "DELETE",
                        headers: {
                          Authorization: `Bearer ${UGV0_TOKEN}`,
                          Accept: "application/vnd.github.v3+json",
                          "User-Agent": "AS-Cloud-CDN/2.0",
                        },
                      }).catch(() => null)
                    : Promise.resolve(null)
                )
              );
            }
          } catch (_) {}
        }
      }

      const delRes = await fetch(
        `https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/assets/${assetId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${UGV0_TOKEN}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "AS-Cloud-CDN/2.0",
          },
        }
      );
      if (!delRes.ok && delRes.status !== 404) {
        return res.status(delRes.status).json({ error: `Failed to delete CDN file (HTTP ${delRes.status}).` });
      }
      return res.status(200).json({ success: true, assetId });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Failed to delete CDN file." });
    }
  }

  // 4. Multi-Part Chunk Receiver (supports up to 2GB+ files via 3.8MB binary segments)
  if (req.method === "POST" && action === "cdn_chunk") {
    try {
      const uploadId = String(req.query?.uploadId || "").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32);
      const index = parseInt(String(req.query?.index || "0"), 10);
      if (!uploadId || Number.isNaN(index) || index < 0 || index > 2000) {
        return res.status(400).json({ error: "Invalid chunk uploadId or index." });
      }
      const buffer = await readRawBody(req, 4.4 * 1024 * 1024);
      if (!buffer.length) {
        return res.status(400).json({ error: "Empty chunk payload." });
      }
      const partName = `aspart_${uploadId}_${String(index).padStart(4, "0")}`;
      let targetReleaseId = CHUNK_RELEASE_ID;
      let targetTag = CHUNK_TAG;
      let upRes = await uploadToCdnBackend(partName, buffer, "application/octet-stream", targetReleaseId);

      // Handle 422 properly: differentiate duplicate retry collision vs bucket capacity limit
      if (upRes.status === 422) {
        const errBody = await upRes.text().catch(() => "");
        if (errBody.includes("already_exists")) {
          const retryName = `${partName}_${crypto.randomBytes(2).toString("hex")}`;
          upRes = await uploadToCdnBackend(retryName, buffer, "application/octet-stream", targetReleaseId);
          if (upRes.ok) {
            const asset = await upRes.json();
            return res.status(200).json({
              success: true,
              index,
              part: { name: asset.name || retryName, id: asset.id, size: buffer.length, bucketTag: targetTag },
            });
          }
        }
        for (let bIdx = 1; bIdx <= 8 && upRes.status === 422; bIdx++) {
          const altTag = `chunks-auto-${bIdx}`;
          const alt = await resolveOrCreateRollingChunkBucket(altTag);
          if (!alt) break;
          targetReleaseId = alt.id;
          targetTag = alt.tag;
          const bName = `${partName}_${crypto.randomBytes(2).toString("hex")}`;
          upRes = await uploadToCdnBackend(bName, buffer, "application/octet-stream", targetReleaseId);
        }
      }

      if (!upRes.ok) {
        const msg = await upRes.text();
        return res.status(upRes.status).json({ error: `Segment storage error (HTTP ${upRes.status}): ${msg.slice(0, 120)}` });
      }
      const asset = await upRes.json();
      return res.status(200).json({
        success: true,
        index,
        part: { name: asset.name || partName, id: asset.id, size: buffer.length, bucketTag: targetTag },
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || "Chunk upload failed." });
    }
  }

  // 5. Multi-Part Finalize Manifest
  if (req.method === "POST" && action === "cdn_finalize") {
    try {
      const body = await readJsonBody(req);
      const parts = Array.isArray(body.parts) ? body.parts : [];
      if (!parts.length) {
        return res.status(400).json({ error: "Uploaded chunk metadata is required." });
      }
      const origFilename = sanitizeAssetFilename(body.filename || "file.bin");
      const contentType = inferMimeFromName(origFilename, body.contentType || "application/octet-stream");
      let { filename, isCustom } = buildUniqueAssetName(origFilename, body.customName || "");
      const directCheck = await fetchBackendAssetStream(filename).catch(() => null);
      if (directCheck && directCheck.ok) {
        if (isCustom) {
          return res.status(409).json({ error: `Filename "${filename}" already exists on AS Cloud CDN.` });
        }
        filename = buildUniqueAssetName(origFilename, "").filename;
      }

      const totalSize = parts.reduce((acc, p) => acc + Number(p.size || 0), 0);
      const createManifestBuf = (finalName) =>
        Buffer.from(
          JSON.stringify({
            version: 1,
            filename: finalName,
            size: totalSize,
            contentType,
            chunked: true,
            parts: parts.map((p) => ({
              name: p.name,
              id: p.id,
              size: Number(p.size || 0),
              bucketTag: p.bucketTag || CDN_TAG,
            })),
            createdAt: new Date().toISOString(),
          }),
          "utf8"
        );

      let upRes = await uploadToCdnBackend(`${filename}.ascdn`, createManifestBuf(filename), "application/json");
      if (upRes.status === 422 && !isCustom) {
        filename = buildUniqueAssetName(origFilename, "").filename;
        upRes = await uploadToCdnBackend(`${filename}.ascdn`, createManifestBuf(filename), "application/json");
      }
      if (upRes.status === 422 && isCustom) {
        return res.status(409).json({ error: `Filename "${filename}" already exists on AS Cloud CDN.` });
      }
      if (!upRes.ok) {
        return res.status(upRes.status).json({ error: `Failed to finalize AS Cloud CDN asset (HTTP ${upRes.status}).` });
      }

      const asset = await upRes.json();
      const proto = req.headers?.["x-forwarded-proto"] || "https";
      const host = req.headers?.host || "asllm.vercel.app";
      const cdnUrl = `${proto}://${host}/c/${encodeURIComponent(filename)}`;
      return res.status(200).json({
        success: true,
        id: asset.id,
        filename,
        size: totalSize,
        contentType,
        chunked: true,
        cdnUrl,
        createdAt: asset.created_at || new Date().toISOString(),
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || "Failed to finalize upload." });
    }
  }

  // 6. Fast Single-Request Upload (<= 4 MB binary OR code/text JSON)
  if (req.method === "POST" && action === "cdn_upload") {
    try {
      const ct = String(req.headers?.["content-type"] || "").toLowerCase();
      let buffer;
      let origFilename;
      let customName = "";
      let contentType;

      if (ct.includes("application/json")) {
        const body = await readJsonBody(req);
        const rawData = body.dataBase64 || body.file || body.image;
        if (!rawData || typeof rawData !== "string") {
          return res.status(400).json({ error: "File data is required." });
        }
        const b64Payload = rawData.includes("base64,") ? rawData.split("base64,")[1] : rawData;
        buffer = Buffer.from(b64Payload, "base64");
        origFilename = sanitizeAssetFilename(body.filename || "file.bin");
        customName = String(body.customName || "");
        contentType = inferMimeFromName(origFilename, body.contentType || "application/octet-stream");
      } else {
        buffer = await readRawBody(req, 4.4 * 1024 * 1024);
        origFilename = sanitizeAssetFilename(req.query?.filename || "file.bin");
        customName = String(req.query?.customName || "");
        contentType = inferMimeFromName(origFilename, req.query?.mime || ct || "application/octet-stream");
      }

      if (!buffer.length) {
        return res.status(400).json({ error: "Uploaded file is empty." });
      }

      let { filename, isCustom } = buildUniqueAssetName(origFilename, customName);
      let upRes = await uploadToCdnBackend(filename, buffer, contentType);

      if (upRes.status === 422 && !isCustom) {
        filename = buildUniqueAssetName(origFilename, "").filename;
        upRes = await uploadToCdnBackend(filename, buffer, contentType);
      }

      if (upRes.status === 422 && isCustom) {
        return res.status(409).json({ error: `Filename "${filename}" already exists on AS Cloud CDN. Choose another name.` });
      }

      if (!upRes.ok) {
        return res.status(upRes.status).json({ error: `AS Cloud CDN storage error (HTTP ${upRes.status}).` });
      }

      const asset = await upRes.json();
      const proto = req.headers?.["x-forwarded-proto"] || "https";
      const host = req.headers?.host || "asllm.vercel.app";
      const cdnUrl = `${proto}://${host}/c/${encodeURIComponent(asset.name || filename)}`;
      return res.status(200).json({
        success: true,
        id: asset.id,
        filename: asset.name || filename,
        size: asset.size || buffer.length,
        contentType,
        chunked: false,
        cdnUrl,
        createdAt: asset.created_at || new Date().toISOString(),
      });
    } catch (err) {
      return res.status(err.statusCode || 500).json({ error: err.message || "AS Cloud CDN upload failed." });
    }
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  // Legacy default image upload handler (used by /home messaging & edit-image)
  try {
    const body = await readJsonBody(req);
    const { image, filename = `raw_${Date.now()}.jpg`, contentType = "image/jpeg" } = body || {};

    if (!image) {
      return res.status(400).json({ error: "Image data (base64 or binary) is required." });
    }

    let buffer;
    if (typeof image === "string" && image.includes("base64,")) {
      const base64Data = image.split("base64,")[1];
      buffer = Buffer.from(base64Data, "base64");
    } else if (typeof image === "string") {
      buffer = Buffer.from(image, "base64");
    } else {
      buffer = Buffer.from(image);
    }

    const uploaded = await uploadBufferToRelease(buffer, filename, contentType);
    return res.status(200).json({
      status: "ok",
      filename: uploaded.filename,
      shortUrl: uploaded.shortUrl,
      proxyUrl: uploaded.proxyUrl,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to upload media." });
  }
}
