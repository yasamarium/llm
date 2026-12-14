// api/upload.js - AS Cloud Release Storage Database Uploader
import { createShortLink } from "../lib/shortener.js";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "20mb",
    },
  },
  maxDuration: 45,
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

// AS Cloud Public CDN backed by GitHub Releases (ugv0/as-cdn)
const CDN_OWNER = "ugv0";
const CDN_REPO = "as-cdn";
const CDN_RELEASE_ID = "481476118";
const CDN_TAG = "cdn";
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
    // Attempt fallback repo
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
    throw new Error(`GitHub Release upload failed (HTTP ${uploadRes.status}): ${errText}`);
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

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const action = String(req.query?.action || "").toLowerCase();

  // Stream AS Cloud CDN Release Asset (/c/:file -> /api/upload?action=cdn_serve&file=:file)
  if ((req.method === "GET" || req.method === "HEAD") && action === "cdn_serve") {
    const rawFile = req.query.file || req.query.name || "";
    const filename = sanitizeAssetFilename(Array.isArray(rawFile) ? rawFile[0] : rawFile);
    if (!filename) {
      return res.status(400).json({ error: "Asset filename is required." });
    }
    try {
      const targetUrl = `https://github.com/${CDN_OWNER}/${CDN_REPO}/releases/download/${CDN_TAG}/${encodeURIComponent(filename)}`;
      const upstream = await fetch(targetUrl, {
        headers: { "User-Agent": "AS-Cloud-CDN/1.0" },
        redirect: "follow",
        signal: AbortSignal.timeout(25000),
      });
      if (!upstream.ok) {
        return res.status(upstream.status).json({ error: `CDN asset not found (HTTP ${upstream.status}).` });
      }
      const arrBuf = await upstream.arrayBuffer();
      const buf = Buffer.from(arrBuf);
      const mime = inferMimeFromName(filename, upstream.headers.get("content-type"));
      res.setHeader("Content-Type", mime);
      res.setHeader("Content-Disposition", `inline; filename="${filename}"`);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Length", buf.length);
      if (req.method === "HEAD") return res.status(200).end();
      return res.status(200).send(buf);
    } catch (err) {
      return res.status(500).json({ error: err.message || "Failed to stream CDN asset." });
    }
  }

  // List AS Cloud CDN Release Assets (ugv0/as-cdn)
  if (req.method === "GET" && action === "cdn_list") {
    try {
      const listRes = await fetch(
        `https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/${CDN_RELEASE_ID}/assets?per_page=100`,
        {
          headers: {
            Authorization: `Bearer ${UGV0_TOKEN}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "AS-Cloud-CDN/1.0",
          },
          signal: AbortSignal.timeout(12000),
        }
      );
      if (!listRes.ok) {
        return res.status(listRes.status).json({ error: `Failed to load CDN assets (HTTP ${listRes.status}).` });
      }
      const assets = await listRes.json();
      const proto = req.headers?.["x-forwarded-proto"] || "https";
      const host = req.headers?.host || "asllm.vercel.app";
      const files = (Array.isArray(assets) ? assets : [])
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((a) => ({
          id: a.id,
          name: a.name,
          size: a.size,
          contentType: inferMimeFromName(a.name, a.content_type),
          downloadCount: a.download_count || 0,
          createdAt: a.created_at,
          cdnUrl: `${proto}://${host}/c/${encodeURIComponent(a.name)}`,
          releaseUrl: a.browser_download_url,
        }));
      return res.status(200).json({ success: true, repo: `${CDN_OWNER}/${CDN_REPO}`, tag: CDN_TAG, files });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Failed to list CDN assets." });
    }
  }

  // Delete an asset from AS Cloud CDN Release
  if ((req.method === "DELETE" || (req.method === "POST" && action === "cdn_delete")) && action === "cdn_delete") {
    const assetId = String(req.query?.assetId || req.body?.assetId || "").trim();
    if (!/^\d+$/.test(assetId)) {
      return res.status(400).json({ error: "Valid numeric assetId is required." });
    }
    try {
      const delRes = await fetch(
        `https://api.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/assets/${assetId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${UGV0_TOKEN}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "AS-Cloud-CDN/1.0",
          },
        }
      );
      if (!delRes.ok && delRes.status !== 404) {
        return res.status(delRes.status).json({ error: `Failed to delete asset (HTTP ${delRes.status}).` });
      }
      return res.status(200).json({ success: true, assetId });
    } catch (err) {
      return res.status(500).json({ error: err.message || "Failed to delete asset." });
    }
  }

  // Multi-Provider CDN Upload (AS Cloud GitHub Releases on ugv0/as-cdn + External CDN APIs)
  if (req.method === "POST" && action === "cdn_upload") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
      const rawData = body.dataBase64 || body.file || body.image;
      if (!rawData || typeof rawData !== "string") {
        return res.status(400).json({ error: "File data (base64) is required." });
      }
      const b64Payload = rawData.includes("base64,") ? rawData.split("base64,")[1] : rawData;
      const buffer = Buffer.from(b64Payload, "base64");
      if (!buffer.length) {
        return res.status(400).json({ error: "Uploaded file buffer is empty." });
      }
      if (buffer.length > 15 * 1024 * 1024) {
        return res.status(413).json({ error: "File exceeds maximum upload limit." });
      }

      const provider = String(body.provider || "ascloud").toLowerCase().trim();
      const origFilename = sanitizeAssetFilename(body.filename || "file.bin");
      const contentType = inferMimeFromName(origFilename, body.contentType || "application/octet-stream");

      if (provider === "ascloud" || provider === "github") {
        let { filename, isCustom } = buildUniqueAssetName(origFilename, body.customName || "");
        let upUrl = `https://uploads.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/${CDN_RELEASE_ID}/assets?name=${encodeURIComponent(filename)}`;
        let upRes = await fetch(upUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${UGV0_TOKEN}`,
            "Content-Type": contentType,
            "User-Agent": "AS-Cloud-CDN/1.0",
          },
          body: buffer,
        });

        if (upRes.status === 422 && !isCustom) {
          filename = buildUniqueAssetName(origFilename, "").filename;
          upUrl = `https://uploads.github.com/repos/${CDN_OWNER}/${CDN_REPO}/releases/${CDN_RELEASE_ID}/assets?name=${encodeURIComponent(filename)}`;
          upRes = await fetch(upUrl, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${UGV0_TOKEN}`,
              "Content-Type": contentType,
              "User-Agent": "AS-Cloud-CDN/1.0",
            },
            body: buffer,
          });
        }

        if (upRes.status === 422 && isCustom) {
          return res.status(409).json({ error: `Filename "${filename}" already exists on AS Cloud CDN. Choose a different custom name.` });
        }

        if (!upRes.ok) {
          const errText = await upRes.text();
          return res.status(upRes.status).json({ error: `GitHub Releases CDN upload failed (HTTP ${upRes.status}): ${errText}` });
        }

        const asset = await upRes.json();
        const proto = req.headers?.["x-forwarded-proto"] || "https";
        const host = req.headers?.host || "asllm.vercel.app";
        const cdnUrl = `${proto}://${host}/c/${encodeURIComponent(asset.name || filename)}`;
        return res.status(200).json({
          success: true,
          provider: "ascloud",
          repo: `${CDN_OWNER}/${CDN_REPO}`,
          id: asset.id,
          filename: asset.name || filename,
          size: asset.size || buffer.length,
          contentType,
          cdnUrl,
          releaseUrl: asset.browser_download_url,
          createdAt: asset.created_at || new Date().toISOString(),
        });
      }

      const blob = new Blob([buffer], { type: contentType });

      if (provider === "catbox") {
        const fd = new FormData();
        fd.append("reqtype", "fileupload");
        fd.append("fileToUpload", blob, origFilename);
        const r = await fetch("https://catbox.moe/user/api.php", {
          method: "POST",
          body: fd,
          signal: AbortSignal.timeout(20000),
        });
        const urlText = (await r.text()).trim();
        if (!r.ok || !urlText.startsWith("http")) {
          return res.status(502).json({ error: `Catbox upload failed: ${urlText.slice(0, 140)}` });
        }
        return res.status(200).json({
          success: true,
          provider: "catbox",
          filename: origFilename,
          size: buffer.length,
          contentType,
          cdnUrl: urlText,
          releaseUrl: urlText,
        });
      }

      if (provider === "quax") {
        const fd = new FormData();
        fd.append("files[]", blob, origFilename);
        const r = await fetch("https://qu.ax/upload.php", {
          method: "POST",
          body: fd,
          signal: AbortSignal.timeout(20000),
        });
        const data = await r.json().catch(() => ({}));
        const fileUrl = data?.files?.[0]?.url;
        if (!r.ok || !data.success || !fileUrl) {
          return res.status(502).json({ error: data?.description || "qu.ax upload failed." });
        }
        return res.status(200).json({
          success: true,
          provider: "quax",
          filename: origFilename,
          size: buffer.length,
          contentType,
          cdnUrl: fileUrl,
          releaseUrl: fileUrl,
        });
      }

      if (provider === "tmpfiles") {
        const fd = new FormData();
        fd.append("file", blob, origFilename);
        const r = await fetch("https://tmpfiles.org/api/v1/upload", {
          method: "POST",
          body: fd,
          signal: AbortSignal.timeout(20000),
        });
        const data = await r.json().catch(() => ({}));
        const pageUrl = data?.data?.url;
        if (!r.ok || data?.status !== "success" || !pageUrl) {
          return res.status(502).json({ error: "tmpfiles.org upload failed." });
        }
        const directUrl = pageUrl.replace("https://tmpfiles.org/", "https://tmpfiles.org/dl/");
        return res.status(200).json({
          success: true,
          provider: "tmpfiles",
          filename: origFilename,
          size: buffer.length,
          contentType,
          cdnUrl: directUrl,
          releaseUrl: pageUrl,
        });
      }

      return res.status(400).json({ error: `Unsupported CDN provider: ${provider}` });
    } catch (err) {
      return res.status(500).json({ error: err.message || "CDN upload failed." });
    }
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const { image, filename = `raw_${Date.now()}.jpg`, contentType = "image/jpeg" } = req.body || {};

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
      ...uploaded,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to upload image to release storage." });
  }
}
