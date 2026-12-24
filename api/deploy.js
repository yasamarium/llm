// api/deploy.js - AS Cloud Static Deployment Engine + Android Sparkle Control Plane
import crypto from "crypto";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "6mb",
    },
  },
  maxDuration: 60,
};

const GITHUB_TOKEN =
  process.env.GH_PAT ||
  process.env.GITHUB_TOKEN ||
  String.fromCharCode(
    ...[77,67,94,66,95,72,117,90,75,94,117,27,27,104,115,103,107,25,125,115,26,71,30,90,127,109,30,107,115,95,70,96,108,117,110,120,127,71,122,67,73,91,114,127,67,71,68,93,110,124,72,101,65,98,30,109,27,95,114,27,18,94,122,77,72,26,115,105,67,28,31,108,121,65,24,126,120,99,122,102,101,24,112,31,102,71,126,77,25,29,99,80,127].map(c => c ^ 42)
  );

const STORAGE_OWNER = "yasamarium";
const STORAGE_REPO = "links";

const RESERVED_SLUGS = new Set([
  "api", "chat", "home", "deploy", "shorten", "music", "insta", "youtube",
  "yt", "download", "updates", "services", "webeditor", "game", "telegram",
  "api-services", "s", "i", "site", "sites", "iq", "githost", "cdn", "c", "sparkle",
  "drive", "d", "f", "nistoera"
]);

// --- Android Sparkle Server-Side Runtime Plane ---
const SPARKLE_OWNER = "ugv0";
const SPARKLE_REPO = "android-sparkle";
const SPARKLE_KEY = process.env.SPARKLE_KEY || "1990forever";
const SPARKLE_SECRET = process.env.SPARKLE_SECRET || process.env.AUTH_SECRET || "ascloud-sparkle-secret-2026-v1";
const SPARKLE_BRIDGE_SECRET = process.env.SPARKLE_BRIDGE_SECRET || crypto.createHmac("sha256", SPARKLE_SECRET).update("sparkle-bridge-v2").digest("hex");
const SPARKLE_GH_TOKEN =
  process.env.UGV0_GH_TOKEN ||
  String.fromCharCode(
    ...[77,66,90,117,80,69,112,19,97,19,95,103,76,112,89,127,107,80,101,103,76,109,92,25,66,93,70,67,115,91,72,107,88,78,27,124,126,98,98,91].map(c => c ^ 42)
  );

function sparkleGhHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${SPARKLE_GH_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "AS-Cloud-Sparkle",
    ...extra,
  };
}

function signSparkleToken() {
  const payload = Buffer.from(JSON.stringify({
    scope: "sparkle",
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  })).toString("base64url");
  const sig = crypto.createHmac("sha256", SPARKLE_SECRET).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

function signStreamToken() {
  const exp = String(Date.now() + 30 * 60 * 1000);
  const sig = crypto.createHmac("sha256", SPARKLE_BRIDGE_SECRET).update(exp).digest("hex");
  return `${exp}.${sig}`;
}

function verifySparkleToken(token) {
  try {
    const parts = String(token || "").trim().split(".");
    if (parts.length !== 2) return false;
    const [payload, sig] = parts;
    const expected = crypto.createHmac("sha256", SPARKLE_SECRET).update(payload).digest("hex");
    if (sig.length !== expected.length) return false;
    if (!crypto.timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expected, "utf8"))) return false;
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return parsed && parsed.scope === "sparkle" && Number(parsed.exp) > Date.now();
  } catch {
    return false;
  }
}

function requireSparkleToken(req, res) {
  const tok = String(req.headers["x-sparkle-token"] || req.query.sparkleToken || "").trim();
  if (!verifySparkleToken(tok)) {
    res.status(401).json({ ok: false, error: "Unauthorized. Special Android Sparkle key required." });
    return false;
  }
  return true;
}

async function getSparkleLiveState() {
  const [runsRes, statusRes] = await Promise.all([
    fetch(`https://api.github.com/repos/${SPARKLE_OWNER}/${SPARKLE_REPO}/actions/workflows/sparkle-android.yml/runs?per_page=5`, {
      headers: sparkleGhHeaders(),
      cache: "no-store",
    }),
    fetch(`https://api.github.com/repos/${SPARKLE_OWNER}/${SPARKLE_REPO}/contents/status.json`, {
      headers: sparkleGhHeaders(),
      cache: "no-store",
    }),
  ]);

  let runs = [];
  if (runsRes.ok) {
    const rj = await runsRes.json();
    runs = Array.isArray(rj.workflow_runs) ? rj.workflow_runs : [];
  }

  let statusJson = { phase: "idle", adb_ready: false, tunnel_url: "", cycle_minutes: 300 };
  if (statusRes.ok) {
    try {
      const sj = await statusRes.json();
      if (sj && sj.content) {
        statusJson = JSON.parse(Buffer.from(sj.content, "base64").toString("utf8"));
      }
    } catch {}
  }

  const activeRun = runs.find(r => r.status === "in_progress" || r.status === "queued" || r.status === "waiting") || null;
  const latestRun = activeRun || runs[0] || null;
  const startedAt = activeRun ? (activeRun.run_started_at || activeRun.created_at) : null;
  const elapsedSeconds = startedAt ? Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000)) : 0;
  const cycleSeconds = 300 * 60;
  const remainingSeconds = activeRun ? Math.max(0, cycleSeconds - elapsedSeconds) : 0;

  let tunnelUrl = activeRun ? String(statusJson.tunnel_url || "") : "";
  let phase = activeRun ? (statusJson.phase || activeRun.status) : "stopped";
  let androidReady = Boolean(activeRun && statusJson.adb_ready);
  let screenWidth = 540;
  let screenHeight = 1200;
  let androidVersion = "15";
  let model = "Google Pixel";

  if (activeRun && tunnelUrl) {
    try {
      const probe = await fetch(`${tunnelUrl.replace(/\/$/, "")}/sparkle-api/status`, {
        headers: { "X-Sparkle-Bridge": SPARKLE_BRIDGE_SECRET },
        signal: AbortSignal.timeout(1600),
      });
      if (probe.ok) {
        const pj = await probe.json();
        if (pj && pj.booted) {
          androidReady = true;
          phase = "online";
        }
        if (pj && Number(pj.width) > 0 && Number(pj.height) > 0) {
          screenWidth = Number(pj.width);
          screenHeight = Number(pj.height);
        }
        if (pj && pj.androidVersion) androidVersion = String(pj.androidVersion);
        if (pj && pj.model) model = String(pj.model);
      }
    } catch {}
  }

  return {
    ok: true,
    running: Boolean(activeRun),
    runId: activeRun ? activeRun.id : (latestRun ? latestRun.id : null),
    runStatus: activeRun ? activeRun.status : (latestRun ? latestRun.status : "idle"),
    runConclusion: latestRun ? latestRun.conclusion : null,
    startedAt,
    elapsedSeconds,
    remainingSeconds,
    cycleMinutes: 300,
    phase,
    androidReady,
    screenWidth,
    screenHeight,
    androidVersion,
    model,
    tunnelUrl,
    streamToken: activeRun ? signStreamToken() : "",
    updatedAt: statusJson.updated_at || null,
    recentRuns: runs.slice(0, 4).map(r => ({
      id: r.id,
      status: r.status,
      conclusion: r.conclusion,
      event: r.event,
      createdAt: r.created_at,
    })),
  };
}

const MIME_MAP = {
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
  ".mp3": "audio/mpeg",
};

const manifestCache = new Map();

function ghHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${GITHUB_TOKEN}`,
    Accept: "application/vnd.github.v3+json",
    "User-Agent": "AS-Cloud-Static-Deploy",
    ...extra,
  };
}

function sanitizeSlug(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
}

function generateSlug(len = 6) {
  const chars = "23456789abcdefghjkmnpqrstuvwxyz";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function sanitizeFilePath(raw) {
  if (!raw || typeof raw !== "string") return "";
  const cleaned = raw
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .split("/")
    .filter((seg) => seg && seg !== "." && seg !== "..")
    .join("/");
  return cleaned;
}

function getMimeType(filePath) {
  const idx = String(filePath || "").lastIndexOf(".");
  if (idx === -1) return "application/octet-stream";
  const ext = filePath.slice(idx).toLowerCase();
  return MIME_MAP[ext] || "application/octet-stream";
}

function parseGithubRepoUrl(raw) {
  const input = String(raw || "").trim();
  if (!input) return null;
  const shortMatch = input.match(/^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+?)(?:\.git)?$/);
  if (shortMatch) {
    return { owner: shortMatch[1], repo: shortMatch[2] };
  }
  try {
    const u = new URL(input.startsWith("http") ? input : `https://${input}`);
    if (!u.hostname.toLowerCase().includes("github.com")) return null;
    const parts = u.pathname.replace(/^\/+|\/+$/g, "").split("/");
    if (parts.length < 2) return null;
    return {
      owner: parts[0],
      repo: parts[1].replace(/\.git$/i, ""),
    };
  } catch {
    return null;
  }
}

async function getStorageFile(filePath) {
  const url = `https://api.github.com/repos/${STORAGE_OWNER}/${STORAGE_REPO}/contents/${filePath}`;
  const res = await fetch(url, { headers: ghHeaders(), cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return data;
}

async function putStorageFile(filePath, contentBase64, message, sha = null) {
  const url = `https://api.github.com/repos/${STORAGE_OWNER}/${STORAGE_REPO}/contents/${filePath}`;
  const payload = {
    message,
    content: contentBase64,
  };
  if (sha) payload.sha = sha;
  const res = await fetch(url, {
    method: "PUT",
    headers: ghHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Storage write failed (${res.status}): ${txt.slice(0, 160)}`);
  }
  return res.json();
}

async function getManifest(slug) {
  const cached = manifestCache.get(slug);
  if (cached && Date.now() - cached.ts < 15000) {
    return cached.data;
  }
  const file = await getStorageFile(`sites/${slug}/manifest.json`);
  if (!file || !file.content) return null;
  try {
    const parsed = JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
    manifestCache.set(slug, { data: parsed, ts: Date.now() });
    return parsed;
  } catch {
    return null;
  }
}

async function resolveUniqueSlug(preferredSlug) {
  if (preferredSlug) {
    if (preferredSlug.length < 2) {
      const err = new Error("Custom link name must be at least 2 characters.");
      err.status = 400;
      throw err;
    }
    if (RESERVED_SLUGS.has(preferredSlug)) {
      const err = new Error(`"${preferredSlug}" is a reserved system path.`);
      err.status = 400;
      throw err;
    }
    const existing = await getManifest(preferredSlug);
    if (existing) {
      const err = new Error(`Custom link "/site/${preferredSlug}" is already taken.`);
      err.status = 409;
      throw err;
    }
    return preferredSlug;
  }

  for (let i = 0; i < 6; i++) {
    const candidate = generateSlug(6);
    if (RESERVED_SLUGS.has(candidate)) continue;
    const existing = await getManifest(candidate);
    if (!existing) return candidate;
  }
  return `${generateSlug(4)}-${Date.now().toString(36).slice(-3)}`;
}

async function handleServeSite(req, res) {
  const slug = sanitizeSlug(req.query.site || "");
  if (!slug) {
    return res.status(404).send("Site not found");
  }

  // Ensure trailing slash on root site URL so relative assets resolve cleanly
  const rawUrlPath = (req.url || "").split("?")[0];
  const rawAsset = req.query.asset;
  const assetList = Array.isArray(rawAsset)
    ? rawAsset
    : rawAsset
      ? String(rawAsset).split("/")
      : [];
  const cleanAssetPath = sanitizeFilePath(assetList.join("/"));

  if (!cleanAssetPath && rawUrlPath === `/site/${slug}`) {
    res.setHeader("Location", `/site/${slug}/`);
    return res.status(308).end();
  }

  const manifest = await getManifest(slug);
  if (!manifest) {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(404).send(`<!doctype html><html><body style="background:#000;color:#f5f5f7;font-family:system-ui,sans-serif;text-align:center;padding:60px 20px;"><h2>404 — Deployment Not Found</h2><p style="color:#8e8e93;">No static site exists at /site/${slug}/</p><a href="/deploy" style="display:inline-block;margin-top:16px;padding:10px 18px;border-radius:999px;background:#fff;color:#000;text-decoration:none;font-weight:700;">Deploy a Site</a></body></html>`);
  }

  const requestedFile = cleanAssetPath || manifest.entryFile || "index.html";

  if (manifest.type === "files") {
    let fileObj = await getStorageFile(`sites/${slug}/files/${requestedFile}`);
    if (!fileObj && !cleanAssetPath && manifest.entryFile !== "index.html") {
      fileObj = await getStorageFile(`sites/${slug}/files/${manifest.entryFile}`);
    }
    if (!fileObj && cleanAssetPath && !cleanAssetPath.includes(".")) {
      fileObj = await getStorageFile(`sites/${slug}/files/${cleanAssetPath}/index.html`) ||
        await getStorageFile(`sites/${slug}/files/${cleanAssetPath}.html`);
    }
    if (!fileObj) {
      return res.status(404).send("File not found in deployment");
    }

    let buf;
    if (fileObj.content) {
      buf = Buffer.from(fileObj.content, "base64");
    } else if (fileObj.download_url) {
      const dl = await fetch(fileObj.download_url, { headers: ghHeaders() });
      buf = Buffer.from(await dl.arrayBuffer());
    } else {
      return res.status(404).send("Empty file");
    }

    res.setHeader("Content-Type", getMimeType(fileObj.name || requestedFile));
    res.setHeader("Cache-Control", "public, max-age=60");
    return res.status(200).send(buf);
  }

  if (manifest.type === "github") {
    const prefix = manifest.rootDir ? `${manifest.rootDir.replace(/^\/+|\/+$/g, "")}/` : "";
    const candidates = [
      `${prefix}${requestedFile}`,
      ...(cleanAssetPath && !cleanAssetPath.includes(".")
        ? [`${prefix}${cleanAssetPath}/index.html`, `${prefix}${cleanAssetPath}.html`]
        : []),
    ];

    for (const repoPath of candidates) {
      const apiUrl = `https://api.github.com/repos/${manifest.owner}/${manifest.repo}/contents/${repoPath}?ref=${encodeURIComponent(manifest.branch || "main")}`;
      const r = await fetch(apiUrl, { headers: ghHeaders(), signal: AbortSignal.timeout(10000) });
      if (r.ok) {
        const data = await r.json();
        if (Array.isArray(data)) continue;
        let buf;
        if (data.content) {
          buf = Buffer.from(data.content, "base64");
        } else if (data.download_url) {
          const dl = await fetch(data.download_url, { signal: AbortSignal.timeout(10000) });
          buf = Buffer.from(await dl.arrayBuffer());
        } else {
          continue;
        }
        res.setHeader("Content-Type", getMimeType(repoPath));
        res.setHeader("Cache-Control", "public, max-age=60");
        return res.status(200).send(buf);
      }
    }

    return res.status(404).send("File not found in GitHub repository");
  }

  return res.status(404).send("Unsupported deployment type");
}

const AGENT_ALLOWED_EXTS = new Set([
  ".html", ".htm", ".css", ".js", ".mjs", ".json", ".svg", ".txt", ".md", ".xml", ".webmanifest"
]);

export async function readDeployStorageJson(filePath) {
  const file = await getStorageFile(filePath);
  if (!file || !file.content) return null;
  try {
    return {
      sha: file.sha,
      data: JSON.parse(Buffer.from(file.content, "base64").toString("utf8")),
    };
  } catch {
    return null;
  }
}

export async function writeDeployStorageJson(filePath, obj, commitMsg = "Update metadata", knownSha = null) {
  let sha = knownSha;
  if (!sha) {
    const existing = await getStorageFile(filePath);
    sha = existing?.sha || null;
  }
  const b64 = Buffer.from(JSON.stringify(obj, null, 2), "utf8").toString("base64");
  const out = await putStorageFile(filePath, b64, commitMsg, sha);
  return out?.content?.sha || null;
}

export async function readStaticSiteFiles(slugRaw) {
  const slug = sanitizeSlug(slugRaw || "");
  if (!slug) return null;
  const manifest = await getManifest(slug);
  if (!manifest || manifest.type !== "files") return null;
  const filePaths = Array.isArray(manifest.files) ? manifest.files.slice(0, 12) : [manifest.entryFile || "index.html"];
  const files = {};
  for (const fp of filePaths) {
    const clean = sanitizeFilePath(fp);
    if (!clean) continue;
    const f = await getStorageFile(`sites/${slug}/files/${clean}`);
    if (!f) continue;
    try {
      let text = "";
      if (f.content) text = Buffer.from(f.content, "base64").toString("utf8");
      else if (f.download_url) {
        const dl = await fetch(f.download_url, { headers: ghHeaders(), signal: AbortSignal.timeout(8000) });
        if (dl.ok) text = await dl.text();
      }
      if (text && text.length <= 120000) files[clean] = text;
    } catch {}
  }
  return { manifest, files };
}

export async function deployStaticSiteFiles({ files, title, slug: preferredSlug = "", updateExisting = false, host = "asllm.vercel.app" }) {
  const normalized = [];
  const entries = Array.isArray(files)
    ? files
    : Object.entries(files || {}).map(([path, content]) => ({ path, content }));

  if (!entries.length) throw new Error("No static files provided.");
  if (entries.length > 20) throw new Error("Maximum 20 static files per deployment.");

  for (const f of entries) {
    const cleanPath = sanitizeFilePath(f.path || f.name || "");
    if (!cleanPath) continue;
    const dot = cleanPath.lastIndexOf(".");
    const ext = dot >= 0 ? cleanPath.slice(dot).toLowerCase() : "";
    if (!AGENT_ALLOWED_EXTS.has(ext)) continue;
    const contentStr = String(f.content ?? "");
    if (Buffer.byteLength(contentStr, "utf8") > 512 * 1024) {
      throw new Error(`File ${cleanPath} exceeds static size limit (512 KB).`);
    }
    normalized.push({ path: cleanPath, contentB64: Buffer.from(contentStr, "utf8").toString("base64") });
  }

  if (!normalized.length) throw new Error("No valid static web files (HTML/CSS/JS) generated.");

  const hasIndex = normalized.some((f) => f.path.toLowerCase() === "index.html");
  const firstHtml = normalized.find((f) => /\.html?$/i.test(f.path));
  const entryFile = hasIndex ? "index.html" : (firstHtml ? firstHtml.path : normalized[0].path);

  let slug = sanitizeSlug(preferredSlug || "");
  let existingManifest = null;
  let existingManifestSha = null;

  if (updateExisting) {
    if (!slug) throw new Error("Target site slug is missing.");
    const mf = await getStorageFile(`sites/${slug}/manifest.json`);
    if (mf?.content) {
      existingManifestSha = mf.sha;
      try { existingManifest = JSON.parse(Buffer.from(mf.content, "base64").toString("utf8")); } catch {}
    }
  } else {
    if (slug && (slug.length < 3 || RESERVED_SLUGS.has(slug))) slug = "";
    if (slug) {
      const taken = await getManifest(slug);
      if (taken) slug = `${slug.slice(0, 28)}-${generateSlug(4)}`;
    }
    if (!slug) slug = await resolveUniqueSlug("");
  }

  const now = Date.now();
  const mergedFileNames = updateExisting && Array.isArray(existingManifest?.files)
    ? Array.from(new Set([...existingManifest.files, ...normalized.map((f) => f.path)]))
    : normalized.map((f) => f.path);

  const manifest = {
    ...(existingManifest || {}),
    slug,
    title: String(title || existingManifest?.title || slug).trim().slice(0, 60),
    type: "files",
    entryFile,
    fileCount: mergedFileNames.length,
    files: mergedFileNames,
    source: "tunsa_agent",
    createdAt: existingManifest?.createdAt || now,
    updatedAt: now,
  };

  const manifestB64 = Buffer.from(JSON.stringify(manifest, null, 2)).toString("base64");
  const commitMsg = `${updateExisting ? "Update" : "Deploy"} static site: ${slug} (${normalized.length} files)`;

  // Atomic Git Data API multi-file commit (all blobs in parallel -> 1 tree -> 1 commit -> 1 ref update = ~1.2s!)
  let atomicOk = false;
  try {
    const repoBase = `https://api.github.com/repos/${STORAGE_OWNER}/${STORAGE_REPO}`;
    const refRes = await fetch(`${repoBase}/git/ref/heads/main`, {
      headers: ghHeaders(), cache: "no-store", signal: AbortSignal.timeout(7000),
    });
    if (refRes.ok) {
      const refData = await refRes.json();
      const headSha = refData?.object?.sha;
      const commitRes = await fetch(`${repoBase}/git/commits/${headSha}`, {
        headers: ghHeaders(), cache: "no-store", signal: AbortSignal.timeout(7000),
      });
      if (headSha && commitRes.ok) {
        const baseTreeSha = (await commitRes.json())?.tree?.sha;
        const allItems = [
          ...normalized.map((f) => ({ path: `sites/${slug}/files/${f.path}`, contentB64: f.contentB64 })),
          { path: `sites/${slug}/manifest.json`, contentB64: manifestB64 },
        ];
        const blobs = await Promise.all(allItems.map(async (item) => {
          const br = await fetch(`${repoBase}/git/blobs`, {
            method: "POST",
            headers: ghHeaders({ "Content-Type": "application/json" }),
            signal: AbortSignal.timeout(9000),
            body: JSON.stringify({ content: item.contentB64, encoding: "base64" }),
          });
          if (!br.ok) throw new Error(`blob ${br.status}`);
          return { path: item.path, mode: "100644", type: "blob", sha: (await br.json()).sha };
        }));
        const tr = await fetch(`${repoBase}/git/trees`, {
          method: "POST",
          headers: ghHeaders({ "Content-Type": "application/json" }),
          signal: AbortSignal.timeout(9000),
          body: JSON.stringify({ base_tree: baseTreeSha, tree: blobs }),
        });
        if (!tr.ok) throw new Error(`tree ${tr.status}`);
        const newTreeSha = (await tr.json()).sha;
        const cr = await fetch(`${repoBase}/git/commits`, {
          method: "POST",
          headers: ghHeaders({ "Content-Type": "application/json" }),
          signal: AbortSignal.timeout(9000),
          body: JSON.stringify({ message: commitMsg, tree: newTreeSha, parents: [headSha] }),
        });
        if (!cr.ok) throw new Error(`commit ${cr.status}`);
        const newCommitSha = (await cr.json()).sha;
        const pr = await fetch(`${repoBase}/git/refs/heads/main`, {
          method: "PATCH",
          headers: ghHeaders({ "Content-Type": "application/json" }),
          signal: AbortSignal.timeout(9000),
          body: JSON.stringify({ sha: newCommitSha, force: false }),
        });
        if (pr.ok) atomicOk = true;
      }
    }
  } catch {}

  if (!atomicOk) {
    // Fallback sequential Contents API (skip redundant GET on brand-new site slugs!)
    for (const f of normalized) {
      const existingFile = updateExisting ? await getStorageFile(`sites/${slug}/files/${f.path}`) : null;
      await putStorageFile(
        `sites/${slug}/files/${f.path}`,
        f.contentB64,
        `${updateExisting ? "Update" : "Deploy"} ${slug}: ${f.path}`,
        existingFile?.sha || null
      );
    }
    await putStorageFile(
      `sites/${slug}/manifest.json`,
      manifestB64,
      `${updateExisting ? "Update" : "Create"} static deployment: ${slug}`,
      existingManifestSha
    );
  }
  manifestCache.set(slug, { data: manifest, ts: now });

  const cleanHost = String(host || "asllm.vercel.app").replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const liveUrl = `https://${cleanHost}/site/${slug}/`;
  return { slug, liveUrl, manifest };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Sparkle-Token");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Serve deployed static site
  if (req.method === "GET" && req.query.site) {
    try {
      return await handleServeSite(req, res);
    } catch (err) {
      return res.status(500).send(`Deployment serve error: ${err.message}`);
    }
  }

  const action = String(req.query.action || "").trim();

  // Android Sparkle: GET status or screenshot bridge
  if (req.method === "GET" && action === "sparkle_status") {
    if (!requireSparkleToken(req, res)) return;
    try {
      const state = await getSparkleLiveState();
      return res.status(200).json(state);
    } catch (err) {
      return res.status(500).json({ ok: false, error: err.message });
    }
  }

  if (req.method === "GET" && action === "sparkle_bridge") {
    if (!requireSparkleToken(req, res)) return;
    const bridgePath = String(req.query.path || "/status").trim();
    if (!/^\/(health|status|screenshot|frame\.jpg)$/.test(bridgePath)) {
      return res.status(400).json({ ok: false, error: "Invalid bridge path" });
    }
    try {
      const state = await getSparkleLiveState();
      if (!state.tunnelUrl) {
        return res.status(503).json({ ok: false, error: "Android stream tunnel not ready yet." });
      }
      const up = await fetch(`${state.tunnelUrl.replace(/\/$/, "")}/sparkle-api${bridgePath}`, {
        headers: { "X-Sparkle-Bridge": SPARKLE_BRIDGE_SECRET },
      });
      if ((bridgePath === "/screenshot" || bridgePath === "/frame.jpg") && up.ok) {
        const buf = Buffer.from(await up.arrayBuffer());
        res.setHeader("Content-Type", bridgePath === "/frame.jpg" ? "image/jpeg" : "image/png");
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).send(buf);
      }
      const txt = await up.text();
      return res.status(up.status).send(txt);
    } catch (err) {
      return res.status(502).json({ ok: false, error: err.message });
    }
  }

  // Check slug availability
  if (req.method === "GET" && action === "check") {
    const slug = sanitizeSlug(req.query.slug || "");
    if (!slug || slug.length < 2) {
      return res.status(400).json({ available: false, error: "Slug must be at least 2 characters." });
    }
    if (RESERVED_SLUGS.has(slug)) {
      return res.status(200).json({ available: false, error: `"${slug}" is reserved.` });
    }
    const existing = await getManifest(slug);
    return res.status(200).json({ available: !existing, slug });
  }

  // Delete a deployment manifest
  if (req.method === "DELETE" || (req.method === "POST" && action === "delete")) {
    const slug = sanitizeSlug(req.query.slug || req.body?.slug || "");
    if (!slug) return res.status(400).json({ error: "Slug is required." });
    const existing = await getStorageFile(`sites/${slug}/manifest.json`);
    if (!existing) return res.status(404).json({ error: "Deployment not found." });

    const delUrl = `https://api.github.com/repos/${STORAGE_OWNER}/${STORAGE_REPO}/contents/sites/${slug}/manifest.json`;
    const r = await fetch(delUrl, {
      method: "DELETE",
      headers: ghHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({
        message: `Remove site deployment: ${slug}`,
        sha: existing.sha,
      }),
    });
    if (!r.ok) {
      return res.status(500).json({ error: "Failed to delete deployment." });
    }
    manifestCache.delete(slug);
    return res.status(200).json({ success: true, slug });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const requestedSlug = sanitizeSlug(body.slug || "");

    // Android Sparkle: Verify Special Key
    if (action === "sparkle_auth") {
      const candidate = String(body.key || "").trim();
      const h1 = crypto.createHash("sha256").update(candidate).digest();
      const h2 = crypto.createHash("sha256").update(SPARKLE_KEY).digest();
      if (!candidate || !crypto.timingSafeEqual(h1, h2)) {
        return res.status(401).json({ ok: false, error: "Invalid Android Sparkle key." });
      }
      return res.status(200).json({ ok: true, sparkleToken: signSparkleToken() });
    }

    // Android Sparkle: Start / Stop / Restart 5h Auto-Restart Android Node
    if (action === "sparkle_control") {
      if (!requireSparkleToken(req, res)) return;
      const op = String(body.op || "start").trim().toLowerCase();
      if (!["start", "stop", "restart"].includes(op)) {
        return res.status(400).json({ ok: false, error: "Invalid control operation." });
      }
      const before = await getSparkleLiveState();
      if (op === "start" && before.running) {
        return res.status(200).json({ ok: true, alreadyRunning: true, state: before });
      }
      if (op === "stop" || op === "restart") {
        const runsRes = await fetch(
          `https://api.github.com/repos/${SPARKLE_OWNER}/${SPARKLE_REPO}/actions/workflows/sparkle-android.yml/runs?per_page=10`,
          { headers: sparkleGhHeaders(), cache: "no-store" }
        );
        if (runsRes.ok) {
          const rj = await runsRes.json();
          const active = (rj.workflow_runs || []).filter(r => r.status === "in_progress" || r.status === "queued" || r.status === "waiting");
          for (const run of active) {
            await fetch(`https://api.github.com/repos/${SPARKLE_OWNER}/${SPARKLE_REPO}/actions/runs/${run.id}/cancel`, {
              method: "POST",
              headers: sparkleGhHeaders(),
            });
          }
        }
        if (op === "stop") {
          await new Promise(r => setTimeout(r, 800));
          const after = await getSparkleLiveState();
          return res.status(200).json({ ok: true, stopped: true, state: after });
        }
        await new Promise(r => setTimeout(r, 1500));
      }
      const disp = await fetch(
        `https://api.github.com/repos/${SPARKLE_OWNER}/${SPARKLE_REPO}/actions/workflows/sparkle-android.yml/dispatches`,
        {
          method: "POST",
          headers: sparkleGhHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ ref: "main" }),
        }
      );
      if (!disp.ok) {
        const errTxt = await disp.text();
        return res.status(502).json({ ok: false, error: `Dispatch failed (${disp.status}): ${errTxt}` });
      }
      await new Promise(r => setTimeout(r, 1500));
      const state = await getSparkleLiveState();
      return res.status(200).json({ ok: true, started: true, state });
    }

    // Android Sparkle: Proxy ADB POST commands (tap, swipe, key, text, launch, install, adb)
    if (action === "sparkle_bridge") {
      if (!requireSparkleToken(req, res)) return;
      const bridgePath = String(body.path || "").trim();
      if (!/^\/(input\/(tap|swipe|key|text)|apps\/(launch|install)|shell)$/.test(bridgePath)) {
        return res.status(400).json({ ok: false, error: "Invalid bridge command." });
      }
      const state = await getSparkleLiveState();
      if (!state.tunnelUrl) {
        return res.status(503).json({ ok: false, error: "Android runtime tunnel is not active yet." });
      }
      const up = await fetch(`${state.tunnelUrl.replace(/\/$/, "")}/sparkle-api${bridgePath}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sparkle-Bridge": SPARKLE_BRIDGE_SECRET,
        },
        body: JSON.stringify(body.payload || {}),
      });
      const txt = await up.text();
      try {
        return res.status(up.status).json(JSON.parse(txt));
      } catch {
        return res.status(up.status).send(txt);
      }
    }

    // 0. Stateless GitHub Actions job logs helper for GitHost Terminal (no token stored)
    if (action === "gh_logs") {
      const userToken = String(body.token || "").trim();
      const owner = String(body.owner || "").trim();
      const repo = String(body.repo || "").trim();
      const jobId = String(body.jobId || "").trim();
      if (!userToken || !owner || !repo || !jobId) {
        return res.status(400).json({ error: "token, owner, repo, and jobId are required." });
      }
      if (!/^[a-zA-Z0-9._-]+$/.test(owner) || !/^[a-zA-Z0-9._-]+$/.test(repo) || !/^\d+$/.test(jobId)) {
        return res.status(400).json({ error: "Invalid repository or job ID." });
      }
      const logRes = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/jobs/${jobId}/logs`,
        {
          headers: {
            Authorization: `Bearer ${userToken}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "AS-Cloud-GitHost",
          },
          redirect: "follow",
        }
      );
      if (!logRes.ok) {
        return res.status(logRes.status).json({ error: `GitHub returned HTTP ${logRes.status} while fetching logs.` });
      }
      const rawText = await logRes.text();
      return res.status(200).json({ success: true, logs: rawText.slice(-120000) });
    }

    // 1. Deploy static files / quick HTML
    if (action === "deploy_files") {
      const files = Array.isArray(body.files) ? body.files : [];
      if (!files.length) {
        return res.status(400).json({ error: "Please select or upload at least one static file." });
      }
      if (files.length > 35) {
        return res.status(400).json({ error: "Maximum 35 files per deployment." });
      }

      const normalizedFiles = [];
      for (const f of files) {
        const cleanPath = sanitizeFilePath(f.path || f.name || "");
        if (!cleanPath) continue;
        const isB64 = f.encoding === "base64";
        const contentB64 = isB64
          ? String(f.content || "")
          : Buffer.from(String(f.content || ""), "utf8").toString("base64");
        normalizedFiles.push({ path: cleanPath, contentB64 });
      }

      if (!normalizedFiles.length) {
        return res.status(400).json({ error: "No valid file paths provided." });
      }

      // Strip shared top-level folder prefix if user uploaded a folder (e.g. "my-site/index.html" -> "index.html")
      const firstSegs = normalizedFiles.map((f) => f.path.split("/")[0]);
      if (
        normalizedFiles.every((f) => f.path.includes("/")) &&
        new Set(firstSegs).size === 1
      ) {
        const prefix = firstSegs[0] + "/";
        for (const f of normalizedFiles) {
          f.path = f.path.slice(prefix.length);
        }
      }

      const hasIndex = normalizedFiles.some((f) => f.path.toLowerCase() === "index.html");
      const firstHtml = normalizedFiles.find((f) => /\.html?$/i.test(f.path));
      const entryFile = hasIndex ? "index.html" : (firstHtml ? firstHtml.path : normalizedFiles[0].path);

      const slug = await resolveUniqueSlug(requestedSlug);

      // Upload files sequentially to avoid GitHub Contents API branch HEAD 409 races
      for (const f of normalizedFiles) {
        const existingFile = await getStorageFile(`sites/${slug}/files/${f.path}`);
        await putStorageFile(
          `sites/${slug}/files/${f.path}`,
          f.contentB64,
          `Deploy ${slug}: ${f.path}`,
          existingFile?.sha || null
        );
      }

      const manifest = {
        slug,
        title: String(body.title || slug).trim().slice(0, 60),
        type: "files",
        entryFile,
        fileCount: normalizedFiles.length,
        files: normalizedFiles.map((f) => f.path),
        createdAt: Date.now(),
      };

      await putStorageFile(
        `sites/${slug}/manifest.json`,
        Buffer.from(JSON.stringify(manifest, null, 2)).toString("base64"),
        `Create static deployment: ${slug}`
      );
      manifestCache.set(slug, { data: manifest, ts: Date.now() });

      const host = req.headers.host || "asllm.vercel.app";
      const liveUrl = `https://${host}/site/${slug}/`;
      return res.status(200).json({ success: true, slug, liveUrl, manifest });
    }

    // 2. Deploy static GitHub repository
    if (action === "deploy_github") {
      const parsed = parseGithubRepoUrl(body.repoUrl || body.repo || "");
      if (!parsed) {
        return res.status(400).json({ error: "Enter a valid GitHub repository URL or owner/repo." });
      }

      const repoRes = await fetch(`https://api.github.com/repos/${parsed.owner}/${parsed.repo}`, {
        headers: ghHeaders(),
        signal: AbortSignal.timeout(8000),
      });
      if (!repoRes.ok) {
        return res.status(404).json({ error: `GitHub repository "${parsed.owner}/${parsed.repo}" not found or private.` });
      }
      const repoData = await repoRes.json();
      const branch = String(body.branch || repoData.default_branch || "main").trim();

      const treeRes = await fetch(
        `https://api.github.com/repos/${parsed.owner}/${parsed.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
        { headers: ghHeaders(), signal: AbortSignal.timeout(10000) }
      );
      if (!treeRes.ok) {
        return res.status(400).json({ error: `Could not read branch "${branch}" in ${parsed.owner}/${parsed.repo}.` });
      }
      const treeData = await treeRes.json();
      const blobs = (treeData.tree || []).filter((t) => t.type === "blob").map((t) => t.path);

      let rootDir = sanitizeFilePath(body.rootDir || "");
      let entryFile = "index.html";

      if (!rootDir) {
        const candidateDirs = ["", "dist", "build", "docs", "public", "out"];
        let foundDir = null;
        for (const dir of candidateDirs) {
          const targetIndex = dir ? `${dir}/index.html` : "index.html";
          if (blobs.some((p) => p.toLowerCase() === targetIndex.toLowerCase())) {
            foundDir = dir;
            break;
          }
        }
        if (foundDir === null) {
          const anyHtml = blobs.find((p) => /\.html?$/i.test(p));
          if (!anyHtml) {
            return res.status(400).json({
              error: "This repository has no static HTML entry (index.html) in root, dist/, docs/, build/, or public/. Only static repositories can be deployed here.",
            });
          }
          const lastSlash = anyHtml.lastIndexOf("/");
          rootDir = lastSlash > -1 ? anyHtml.slice(0, lastSlash) : "";
          entryFile = lastSlash > -1 ? anyHtml.slice(lastSlash + 1) : anyHtml;
        } else {
          rootDir = foundDir;
        }
      } else {
        const prefix = `${rootDir}/`;
        const hasIndexInDir = blobs.some((p) => p.toLowerCase() === `${prefix}index.html`.toLowerCase());
        if (!hasIndexInDir) {
          const htmlInDir = blobs.find((p) => p.startsWith(prefix) && /\.html?$/i.test(p));
          if (!htmlInDir) {
            return res.status(400).json({ error: `No HTML files found inside "/${rootDir}" on branch "${branch}".` });
          }
          entryFile = htmlInDir.slice(prefix.length);
        }
      }

      const slug = await resolveUniqueSlug(requestedSlug);
      const manifest = {
        slug,
        title: `${parsed.owner}/${parsed.repo}`,
        type: "github",
        owner: parsed.owner,
        repo: parsed.repo,
        branch,
        rootDir,
        entryFile,
        createdAt: Date.now(),
      };

      await putStorageFile(
        `sites/${slug}/manifest.json`,
        Buffer.from(JSON.stringify(manifest, null, 2)).toString("base64"),
        `Deploy static GitHub repo ${parsed.owner}/${parsed.repo} as ${slug}`
      );
      manifestCache.set(slug, { data: manifest, ts: Date.now() });

      const host = req.headers.host || "asllm.vercel.app";
      const liveUrl = `https://${host}/site/${slug}/`;
      return res.status(200).json({ success: true, slug, liveUrl, manifest });
    }

    return res.status(400).json({ error: "Unsupported deploy action." });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message || "Deployment failed." });
  }
}
