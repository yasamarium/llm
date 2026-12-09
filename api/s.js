// api/s.js - AS Cloud Multi-Domain Short URL Redirector & Link Creator (/s/:id)
import { resolveShortLink, sanitizeSlug, createShortLink } from "../lib/shortener.js";

export const config = {
  maxDuration: 45,
};

const PROVIDERS = [
  { id: "ascloud", name: "AS Cloud", domain: "asllm.vercel.app/s/", customAlias: true, badge: "Own Domain" },
  { id: "spoo", name: "spoo.me", domain: "spoo.me/", customAlias: true, badge: "Custom Alias" },
  { id: "zip1", name: "zip1.io", domain: "zip1.io/", customAlias: true, badge: "Custom Alias" },
  { id: "tinyurl", name: "TinyURL", domain: "tinyurl.com/", customAlias: false, badge: "Auto Hash" },
  { id: "isgd", name: "is.gd", domain: "is.gd/", customAlias: true, badge: "Custom Alias" },
  { id: "vgd", name: "v.gd", domain: "v.gd/", customAlias: true, badge: "Custom Alias" },
];

function normalizeTargetUrl(raw) {
  let s = String(raw || "").trim();
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    return parsed.toString();
  } catch {
    return "";
  }
}

function sanitizeExternalAlias(raw) {
  if (!raw || typeof raw !== "string") return "";
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 48);
}

async function shortenExternal(provider, targetUrl, customAlias) {
  const headers = { "User-Agent": "ASCloud-Shortener/1.0" };

  if (provider === "spoo") {
    const form = new URLSearchParams({ url: targetUrl });
    if (customAlias) form.set("alias", customAlias);
    const r = await fetch("https://spoo.me/", {
      method: "POST",
      headers: { ...headers, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
      body: form,
      signal: AbortSignal.timeout(10000),
    });
    const text = await r.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    if (!r.ok || !data.short_url) {
      throw new Error(data.AliasError || data.UrlError || data.error || data.message || `spoo.me failed (HTTP ${r.status})`);
    }
    return {
      shortUrl: String(data.short_url).replace(/^http:\/\//i, "https://"),
      slug: String(data.short_url).split("/").pop() || customAlias,
    };
  }

  if (provider === "zip1") {
    const payload = { url: targetUrl };
    if (customAlias) payload.alias = customAlias;
    const r = await fetch("https://zip1.io/api/create", {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });
    const text = await r.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    if (!r.ok || !data.short_url) {
      throw new Error(data.error || data.message || data.detail || `zip1.io failed (HTTP ${r.status})`);
    }
    return {
      shortUrl: data.short_url,
      slug: String(data.short_url).split("/").pop() || customAlias,
    };
  }

  if (provider === "tinyurl") {
    const r = await fetch(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(targetUrl)}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    const text = (await r.text()).trim();
    if (!r.ok || !/^https?:\/\//i.test(text)) {
      throw new Error(text || `TinyURL failed (HTTP ${r.status})`);
    }
    return {
      shortUrl: text,
      slug: text.split("/").pop() || "",
    };
  }

  if (provider === "isgd" || provider === "vgd") {
    const base = provider === "isgd" ? "https://is.gd/create.php" : "https://v.gd/create.php";
    const qs = new URLSearchParams({ format: "json", url: targetUrl });
    if (customAlias) qs.set("shorturl", customAlias);
    const r = await fetch(`${base}?${qs.toString()}`, {
      headers,
      signal: AbortSignal.timeout(8000),
    });
    const text = await r.text();
    let data = {};
    try { data = JSON.parse(text); } catch {}
    if (!r.ok || !data.shorturl) {
      throw new Error(data.errormessage || `${provider === "isgd" ? "is.gd" : "v.gd"} failed (HTTP ${r.status})`);
    }
    return {
      shortUrl: data.shorturl,
      slug: String(data.shorturl).split("/").pop() || customAlias,
    };
  }

  throw new Error(`Unknown shortener provider: ${provider}`);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, HEAD, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Provider discovery
  if (req.method === "GET" && req.query.action === "providers") {
    return res.status(200).json({ providers: PROVIDERS });
  }

  // Handle Creation POST (Link or Paste)
  if (req.method === "POST") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});

      // If paste creation
      if (req.query.type === "paste" || body.type === "paste" || (body.content && !body.url)) {
        const { title, slug, lang, content } = body;
        if (!content || typeof content !== "string") {
          return res.status(400).json({ error: "Content is required for paste." });
        }
        const cleanSlug = (slug && typeof slug === "string")
          ? slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
          : "paste-" + Math.random().toString(36).substring(2, 8);
        return res.status(200).json({
          success: true,
          slug: cleanSlug,
          title: (title && typeof title === "string") ? title.trim() : "Untitled Snippet",
          lang: lang || "plaintext",
          content: content,
          created_at: new Date().toISOString(),
          shareUrl: `/game?p=${cleanSlug}`,
        });
      }

      const targetUrl = normalizeTargetUrl(body.url);
      if (!targetUrl) {
        return res.status(400).json({ error: "Please enter a valid http:// or https:// destination URL." });
      }

      const provider = String(body.provider || "ascloud").toLowerCase().trim();
      const rawAlias = body.alias || body.slug || "";

      if (provider === "ascloud" || provider === "own" || provider === "default") {
        const result = await createShortLink(targetUrl, rawAlias || null, { title: body.title || "" });
        const proto = req.headers?.["x-forwarded-proto"] || "https";
        const host = req.headers?.host || "asllm.vercel.app";
        const fullUrl = `${proto}://${host}/s/${result.slug}`;
        return res.status(200).json({
          success: true,
          provider: "ascloud",
          slug: result.slug,
          targetUrl: result.targetUrl,
          redirectUrl: `/s/${result.slug}`,
          shortUrl: fullUrl,
          customApplied: Boolean(rawAlias && sanitizeSlug(rawAlias)),
        });
      }

      const extAlias = sanitizeExternalAlias(rawAlias);
      const extResult = await shortenExternal(provider, targetUrl, extAlias);
      return res.status(200).json({
        success: true,
        provider,
        slug: extResult.slug,
        targetUrl,
        shortUrl: extResult.shortUrl,
        redirectUrl: extResult.shortUrl,
        customApplied: provider !== "tinyurl" && Boolean(extAlias),
      });
    } catch (err) {
      const code = err.statusCode || 500;
      return res.status(code).json({ error: err.message || "Failed to shorten link." });
    }
  }

  // Handle List Query
  if (req.query.list === "1" || req.query.action === "list") {
    try {
      const dbRes = await fetch("https://raw.githubusercontent.com/yasamarium/cloudgame-db-sessions/main/data/links.json?t=" + Date.now(), { cache: "no-cache" });
      if (dbRes.ok) {
        const links = await dbRes.json();
        return res.status(200).json(Array.isArray(links) ? links : []);
      }
    } catch (e) {}
    return res.status(200).json([]);
  }

  const rawId = req.query.id || req.query.slug;
  if (!rawId || typeof rawId !== "string") {
    return res.status(400).json({ error: "Short ID is required." });
  }

  const cleanSlug = sanitizeSlug(rawId);
  if (!cleanSlug) {
    return res.status(400).json({ error: "Invalid short ID." });
  }

  try {
    let linkRecord = null;
    try {
      linkRecord = await resolveShortLink(cleanSlug);
    } catch (e) {}

    if (!linkRecord || !linkRecord.url) {
      try {
        const dbRes = await fetch("https://raw.githubusercontent.com/yasamarium/cloudgame-db-sessions/main/data/links.json?t=" + Date.now(), { cache: "no-cache" });
        if (dbRes.ok) {
          const links = await dbRes.json();
          if (Array.isArray(links)) {
            const found = links.find(l => l.slug && l.slug.toLowerCase() === cleanSlug.toLowerCase());
            if (found && found.url) {
              linkRecord = found;
            }
          }
        }
      } catch (e) {}
    }

    if (!linkRecord || !linkRecord.url) {
      return res.status(404).json({ error: "Short link not found for slug: " + cleanSlug });
    }

    if (req.query.info === "1" || (req.headers.accept && req.headers.accept.includes("application/json") && !req.headers.accept.includes("text/html"))) {
      return res.status(200).json({ success: true, ...linkRecord });
    }

    res.setHeader("Location", linkRecord.url);
    return res.status(302).end();
  } catch (err) {
    return res.status(500).json({ error: err.message || "Failed to resolve short link." });
  }
}
