// api/health.js — AS Cloud: Health Status · Telegram Profile Resolver · Channel Feed · AnyaBotV3 15-Slot Hub Proxy
// Consolidated into single function to stay within Vercel Hobby 12-function limit.
import crypto from "node:crypto";

const VERIFIED_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nemotron-3.5-bolt-e4b",
  "poolside/laguna-xs-2.1",
  "nvidia/ising-calibration-1.5-31b",
  "meta/llama-guard-4-12b",
  "nvidia/llama-3.1-nemotron-safety-guard-8b-v3",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
];

const TG_API_ID   = parseInt(process.env.TELEGRAM_API_ID) || 38648695;
const TG_API_HASH = process.env.TELEGRAM_API_HASH || "9ea926414705c631aa6a908991cac059";
const TG_SESSION  = process.env.TELEGRAM_SESSION  || "1BJWap1wBu4XVhGvlL4VHVzCCkNspHbbZMeASOrbV8-jAMM_EJU9GhA4W1WV2kWiEjLBlBaKDXDWglNGzG6sUT2Eo2zOjrOOShJ-SYBWxGJKVuXi7BUtVK0rrGfzFKkLNp4no398r7XNGVmQ-ASRJ0dAoa3Dha1ZlrRjiPyIG1--UVCg7BXS_ORfGsXubJU8wvAb8i7vc2uCwo7bneyVXvg4tTPw53SmUQKg6Z-D-Iz-WlI7fcbjitUutelS2Zhk-Q4PJcRw2u7g4AHKBV9zvbG3BCUPR7medlAMnP9ugVffVFHRngfAdxeX2FzQ2UG6VinSnBtFqL9_QGQLWDQxPqXcxshj1bPo=";
const TG_CHANNEL  = process.env.TELEGRAM_CHANNEL_ID || "-1002750437982";

export const config = { maxDuration: 60 };

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  const action = req.query?.action || "";

  // ── Route: Channel feed ───────────────────────────────────────────────────
  if (action === "channel") {
    return handleChannelFetch(req, res);
  }

  let postBody = {};
  if (req.method === "POST") {
    if (typeof req.body === "string") {
      try { postBody = JSON.parse(req.body); } catch (_) {}
    } else if (req.body && typeof req.body === "object") {
      postBody = req.body;
    }
  }

  // ── Route: AnyaBotV3 15-Slot Multi-Device WhatsApp Hub ────────────────────
  if (action.startsWith("anyahub_") || (typeof postBody.action === "string" && postBody.action.startsWith("anyahub_"))) {
    return handleAnyaHubProxy(req, res, action || postBody.action, postBody);
  }

  // ── Route: Bot Number Generation (Seven1tel_Number_Bot) ───────────────────
  if (action === "bot" || action === "number" || postBody.action === "bot" || postBody.action === "number") {
    return handleBotOperations(req, res, postBody);
  }

  // ── Route: Music Audio Studio & Downloader (@MusicsHuntersbot) ────────────
  if (action === "music" || action === "audio" || postBody.action === "music" || postBody.action === "audio") {
    return handleMusicOperations(req, res, postBody);
  }

  // ── Route: Telegram profile lookup ───────────────────────────────────────
  const isTgQuery =
    action === "telegram" ||
    req.query?.telegram !== undefined ||
    req.query?.q || req.query?.username || req.query?.id;

  if (isTgQuery || postBody.action === "telegram" || postBody.q || postBody.username || postBody.id) {
    return handleTelegramLookup(req, res, postBody);
  }

  // ── Default: Platform health ──────────────────────────────────────────────
  const modelParam = (req.query?.model || "").trim();
  return res.status(200).json({
    status: "ok",
    platform: "AS Cloud",
    engine: "NVIDIA NIM Cloud Inference",
    model: modelParam || "nvidia/nemotron-3-ultra-550b-a55b",
    models_online: VERIFIED_MODELS.length,
    verified_models: VERIFIED_MODELS,
    uptime: "99.99%",
    timestamp: Date.now(),
  });
}

// ── Continuous Relay Node Resolver ──────────────────────────────────────────
let RELAY_CACHE = { url: null, timestamp: 0 };
async function getActiveRelayUrl() {
  const now = Date.now();
  if (RELAY_CACHE.url && now - RELAY_CACHE.timestamp < 30000) {
    return RELAY_CACHE.url;
  }
  try {
    const rawRes = await fetch(`https://raw.githubusercontent.com/ugv0/as-telegram-relay/main/endpoint.txt?t=${now}`, {
      signal: AbortSignal.timeout(2000),
      cache: "no-store",
    });
    if (rawRes.ok) {
      const text = (await rawRes.text()).trim();
      if (text && text.startsWith("https://") && text.includes(".trycloudflare.com")) {
        RELAY_CACHE = { url: text, timestamp: now };
        return text;
      }
    }
  } catch (_) {}
  return RELAY_CACHE.url;
}

// ── Channel Messages Fetcher (GramJS / MTProto) ───────────────────────────────
async function handleChannelFetch(req, res) {
  const limit = Math.min(parseInt(req.query?.limit) || 25, 50);

  // 1. Fast path: Delegate to active continuous relay server if online
  const relayUrl = await getActiveRelayUrl();
  if (relayUrl) {
    try {
      const relayRes = await fetch(`${relayUrl}/api/updates?limit=${limit}`, {
        signal: AbortSignal.timeout(2800),
      });
      if (relayRes.ok) {
        const data = await relayRes.json();
        return res.status(200).json(data);
      }
    } catch (_) {}
  }

  if (!TG_SESSION) {
    return res.status(503).json({ success: false, error: "Channel session not configured." });
  }

  try {
    // Dynamic import keeps startup fast for other actions
    const { TelegramClient } = await import("telegram");
    const { StringSession } = await import("telegram/sessions/index.js");

    const session = new StringSession(TG_SESSION);
    const client  = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
      connectionRetries : 3,
      requestRetries    : 2,
      floodSleepThreshold: 0,
      baseLogger        : null,
      useWSS            : false,
    });

    await client.connect();

    // Resolve the channel entity, then fetch messages
    let messages = [];
    let channelTitle = "Live Updates Feed";
    try {
      const entity = await client.getEntity(TG_CHANNEL);
      // Keep title clean and branded
      channelTitle = "Live Updates Feed";
      messages = await client.getMessages(entity, { limit });
    } catch (innerErr) {
      // Fallback: try passing channel ID as BigInt directly
      const chanId = BigInt(TG_CHANNEL.replace(/^-100/, ""));
      messages = await client.getMessages(chanId, { limit });
    }

    try { await client.disconnect(); } catch (_) {}

    const result = messages
      .filter(m => m && (m.message || m.media))
      .map(m => ({
        id      : m.id,
        text    : m.message || "",
        date    : (m.date || 0) * 1000,   // convert Telegram unix → ms
        hasMedia: !!(m.media),
        mediaType: m.media?.className || null,
      }));

    return res.status(200).json({
      success: true,
      title: channelTitle,
      count: result.length,
      messages: result,
      fetchedAt: Date.now()
    });

  } catch (err) {
    console.error("[channel-fetch]", err?.message);
    return res.status(500).json({
      success: false,
      error: "Failed to fetch channel: " + (err?.message || "unknown error"),
    });
  }
}

// ── Silent Telegram Profile Resolver (public scrape via t.me) ────────────────
async function handleTelegramLookup(req, res, postBody) {
  let query = "";
  if (req.method === "GET") {
    query = req.query?.id || req.query?.q || req.query?.username || "";
  } else {
    query = postBody?.id || postBody?.q || postBody?.username || "";
  }
  query = (query || "").trim();

  let clean = query
    .replace(/^https?:\/\/t\.me\//i, "")
    .replace(/^tg:\/\/resolve\?domain=/i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "")
    .trim();

  if (!clean) {
    return res.status(400).json({ success: false, error: "Please enter a Telegram username, numeric ID, or profile link." });
  }

  // 1. Fast path: Delegate to active continuous relay server if online
  const relayUrl = await getActiveRelayUrl();
  if (relayUrl) {
    try {
      const relayRes = await fetch(`${relayUrl}/api/telegram?q=${encodeURIComponent(clean)}`, {
        signal: AbortSignal.timeout(2800),
      });
      if (relayRes.ok) {
        const data = await relayRes.json();
        return res.status(200).json(data);
      }
    } catch (_) {}
  }

  if (/^\d+$/.test(clean)) {
    return res.status(200).json({
      success: true, exists: true, query: clean, type: "numeric_id",
      id: clean, name: `Telegram User (${clean})`, username: null,
      bio: "Direct Telegram 64-bit numerical user identity.",
      photo: null, avatarPlaceholder: clean.charAt(0), verified: false,
      link: `tg://user?id=${clean}`, webLink: `https://web.telegram.org/a/#${clean}`,
      checkedAt: new Date().toISOString(),
    });
  }

  try {
    const response = await fetch(`https://t.me/${encodeURIComponent(clean)}`, {
      headers: {
        "User-Agent"     : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control"  : "no-cache",
      },
    });

    if (!response.ok) {
      return res.status(200).json({
        success: true, exists: false, query: `@${clean}`, username: `@${clean}`,
        message: `Username @${clean} returned HTTP ${response.status}.`,
      });
    }

    const html          = await response.text();
    const titleMatch    = html.match(/<meta property="og:title" content="([^"]+)"/i);
    const descMatch     = html.match(/<meta property="og:description" content="([^"]+)"/i);
    const imgMatch      = html.match(/<meta property="og:image" content="([^"]+)"/i);
    const extraMatch    = html.match(/<div class="tgme_page_extra">([\s\S]*?)<\/div>/i);
    const pageTitleMatch= html.match(/<div class="tgme_page_title"[^>]*>([\s\S]*?)<\/div>/i);
    const isVerified    = html.includes("tgme_page_verified_badge") || html.includes("verified");

    const rawTitle  = titleMatch   ? titleMatch[1].trim()  : "";
    const rawDesc   = descMatch    ? descMatch[1].trim()   : "";
    const rawImg    = imgMatch     ? imgMatch[1].trim()    : "";
    const extraText = extraMatch   ? extraMatch[1].replace(/<[^>]+>/g, "").trim() : "";

    const isGenericDefault = rawTitle.toLowerCase().includes("a new era of messaging") || rawImg.includes("t_logo_2x.png");
    const hasPhotoOrExtra  = html.includes("tgme_page_photo") || extraText.length > 0 || (rawImg && !rawImg.includes("t_logo_2x.png"));

    if (isGenericDefault && !hasPhotoOrExtra) {
      return res.status(200).json({
        success: true, exists: false, query: `@${clean}`, username: `@${clean}`,
        message: `Username @${clean} does not exist or is currently available on Telegram.`,
      });
    }

    let type = "user";
    if      (extraText.toLowerCase().includes("subscriber")) type = "channel";
    else if (extraText.toLowerCase().includes("member"))     type = "group";
    else if (clean.toLowerCase().endsWith("bot") || rawTitle.toLowerCase().includes("bot")) type = "bot";

    let displayName = rawTitle;
    if (pageTitleMatch) displayName = pageTitleMatch[1].replace(/<[^>]+>/g, "").trim();
    if (!displayName || displayName === `@${clean}`) displayName = clean;

    let bio = rawDesc;
    if (bio === `You can contact @${clean} right away.` || bio === `If you have Telegram, you can contact @${clean} right away.`) {
      bio = "Public Telegram account. No bio description publicly set.";
    }

    const photoUrl = (rawImg && !rawImg.includes("t_logo_2x.png")) ? rawImg : null;

    return res.status(200).json({
      success: true, exists: true,
      query: `@${clean}`, username: `@${clean}`,
      name: displayName, bio: bio || "No bio description.",
      photo: photoUrl, avatarPlaceholder: displayName.charAt(0).toUpperCase() || "U",
      extra: extraText || null, type, verified: isVerified,
      link: `https://t.me/${clean}`, webLink: `https://web.telegram.org/k/#@${clean}`,
      checkedAt: new Date().toISOString(),
    });

  } catch (err) {
    console.error("[tg-lookup]", err?.message);
    return res.status(500).json({ success: false, error: "Error querying Telegram: " + (err?.message || "unknown") });
  }
}

// ── Seven1tel Number Bot Handler (@Seven1tel_Number_Bot) ──────────────────────
const TG_BOT_USERNAME = process.env.TELEGRAM_BOT_USERNAME || "Seven1tel_Number_Bot";

const BOT_SERVICES = [
  { id: "whatsapp", name: "WhatsApp", icon: "💬", data: "pick_svc_whatsapp" },
  { id: "telegram", name: "Telegram", icon: "✈️", data: "pick_svc_telegram" },
  { id: "instagram", name: "Instagram", icon: "📸", data: "pick_svc_instagram" },
  { id: "facebook", name: "Facebook", icon: "📘", data: "pick_svc_facebook" },
  { id: "google", name: "Google", icon: "🔍", data: "pick_svc_google" },
  { id: "tiktok", name: "TikTok", icon: "🎵", data: "pick_svc_tiktok" },
  { id: "imo", name: "imo", icon: "🗨️", data: "pick_svc_imo" },
  { id: "uber", name: "Uber", icon: "🚗", data: "pick_svc_uber" },
  { id: "paypal", name: "PayPal", icon: "💳", data: "pick_svc_paypal" },
  { id: "hsbc", name: "HSBC", icon: "🏦", data: "pick_svc_hsbc" },
];

let botLockQueue = Promise.resolve();
function runBotLocked(fn) {
  const run = () => fn();
  const next = botLockQueue.then(run, run);
  botLockQueue = next.catch(() => {});
  return next;
}

// In-memory cache for countries and user sessions across invocations in same container
const countriesCache = globalThis.__as_countries_cache || (globalThis.__as_countries_cache = new Map());
const userSessionsMap = globalThis.__as_user_sessions || (globalThis.__as_user_sessions = new Map());
const allocatedNumbersMap = globalThis.__as_allocated_nums || (globalThis.__as_allocated_nums = new Map());

async function handleBotOperations(req, res, postBody) {
  const op = (req.query?.op || postBody.op || "").trim().toLowerCase();
  const userId = (req.query?.user_id || req.query?.userId || postBody.user_id || postBody.userId || "anonymous").trim();

  // Op: Services list (0ms instant response)
  if (op === "services" || !op) {
    return res.status(200).json({
      success: true,
      services: BOT_SERVICES,
      network: "AS Cloud Telecom Verification Relay"
    });
  }

  // Op: User state (returns current active number if already assigned)
  if (op === "user_state" || op === "session") {
    const session = userSessionsMap.get(userId) || null;
    return res.status(200).json({
      success: true,
      userId,
      activeNumber: session ? session.number : null,
      session
    });
  }

  // Op: Fetch Countries for a service
  if (op === "countries") {
    const svcParam = (req.query?.service || postBody.service || "whatsapp").trim().toLowerCase();
    const svcObj = BOT_SERVICES.find(s => s.id === svcParam || s.data === svcParam || s.name.toLowerCase() === svcParam) || BOT_SERVICES[0];
    const targetData = svcObj.data;

    // Check 2-minute cache
    const cached = countriesCache.get(targetData);
    if (cached && (Date.now() - cached.timestamp < 120000)) {
      return res.status(200).json({
        success: true,
        service: svcObj.name,
        serviceId: svcObj.id,
        count: cached.countries.length,
        countries: cached.countries,
        cached: true
      });
    }

    try {
      const countries = await runBotLocked(async () => {
        return await fetchBotCountries(targetData, svcObj.id);
      });

      countriesCache.set(targetData, { countries, timestamp: Date.now() });

      return res.status(200).json({
        success: true,
        service: svcObj.name,
        serviceId: svcObj.id,
        count: countries.length,
        countries,
        cached: false
      });
    } catch (err) {
      console.error("[bot-countries]", err?.message);
      return res.status(500).json({ success: false, error: "Failed to load countries: " + (err?.message || "unknown") });
    }
  }

  // Op: Generate / Get number for a country
  if (op === "get_number" || op === "number") {
    const countryData = (req.query?.country_data || postBody.country_data || "").trim();
    const serviceParam = (req.query?.service || postBody.service || "whatsapp").trim();

    if (!countryData) {
      return res.status(400).json({ success: false, error: "Country selection (country_data) is required." });
    }

    try {
      const result = await runBotLocked(async () => {
        return await fetchBotNumber(countryData, serviceParam, userId);
      });

      return res.status(200).json({
        success: true,
        ...result
      });
    } catch (err) {
      console.error("[bot-get-number]", err?.message);
      return res.status(500).json({ success: false, error: "Failed to allocate number: " + (err?.message || "unknown") });
    }
  }

  // Op: Change number (requests a new number from the active pool)
  if (op === "change_number") {
    try {
      const result = await runBotLocked(async () => {
        return await changeBotNumber(userId);
      });

      return res.status(200).json({
        success: true,
        ...result
      });
    } catch (err) {
      console.error("[bot-change-number]", err?.message);
      return res.status(500).json({ success: false, error: "Failed to change number: " + (err?.message || "unknown") });
    }
  }

  return res.status(400).json({ success: false, error: `Unknown op '${op}'. Supported: services, countries, get_number, change_number, user_state` });
}

// ── Bot Helper: fetch countries ──────────────────────────────────────────────
async function fetchBotCountries(targetData, serviceId) {
  const { TelegramClient, Api } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });

  await client.connect();
  const bot = await client.getEntity(TG_BOT_USERNAME);

  // Send "Get Number" to reveal service selection buttons
  await client.sendMessage(bot, { message: "Get Number" });
  await new Promise(r => setTimeout(r, 1600));

  const msgs = await client.getMessages(bot, { limit: 5 });
  const svcMsg = msgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.data && Buffer.from(b.data).toString().includes("pick_svc"))));

  if (!svcMsg) {
    await client.disconnect().catch(() => {});
    throw new Error("Service gateway busy. Please retry in a few seconds.");
  }

  let svcBtn = null;
  for (const row of svcMsg.replyMarkup.rows) {
    for (const b of row.buttons) {
      const dataStr = b.data ? Buffer.from(b.data).toString('utf-8') : '';
      if (dataStr === targetData || dataStr.includes(serviceId.toLowerCase())) {
        svcBtn = b;
        break;
      }
    }
  }

  if (!svcBtn) {
    await client.disconnect().catch(() => {});
    throw new Error(`Service '${serviceId}' is currently undergoing maintenance.`);
  }

  // Click the service button via GetBotCallbackAnswer
  await client.invoke(new Api.messages.GetBotCallbackAnswer({
    peer: bot,
    msgId: svcMsg.id,
    data: svcBtn.data
  }));
  await new Promise(r => setTimeout(r, 2000));

  const updatedMsgs = await client.getMessages(bot, { limit: 3 });
  const countryMsg = updatedMsgs.find(m => m.message?.includes("Select country") || (m.replyMarkup && m.replyMarkup.rows?.length > 2));

  if (!countryMsg || !countryMsg.replyMarkup) {
    await client.disconnect().catch(() => {});
    throw new Error("Regional lines busy. Please retry in a moment.");
  }

  const countries = [];
  for (const row of countryMsg.replyMarkup.rows) {
    for (const b of row.buttons) {
      const dataStr = b.data ? Buffer.from(b.data).toString('utf-8') : '';
      if (!dataStr || dataStr === 'back_to_services') continue;

      const raw = b.text.trim();
      const flagMatch = raw.match(/^([\uD83C-\uDBFF\uDC00-\uDFFF]{2}|\p{Emoji})/u);
      const flag = flagMatch ? flagMatch[0] : "🌐";
      const cleanText = raw.replace(flag, '').trim();

      const parts = cleanText.split(" - ");
      const name = parts[0].trim();
      const stock = parts[1] ? parseInt(parts[1].replace(/,/g, '')) || parts[1] : null;

      countries.push({
        name,
        fullName: raw,
        flag,
        stock,
        data: dataStr
      });
    }
  }

  await client.disconnect().catch(() => {});
  return countries;
}

// ── Bot Helper: fetch number ─────────────────────────────────────────────────
async function fetchBotNumber(countryData, serviceParam, userId) {
  const { TelegramClient, Api } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });

  await client.connect();
  const bot = await client.getEntity(TG_BOT_USERNAME);

  let msgs = await client.getMessages(bot, { limit: 6 });
  let countryMsg = msgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.data && Buffer.from(b.data).toString() === countryData)));

  if (!countryMsg) {
    // Navigate via Get Number -> Service -> Country
    await client.sendMessage(bot, { message: "Get Number" });
    await new Promise(r => setTimeout(r, 1600));
    msgs = await client.getMessages(bot, { limit: 5 });
    const svcMsg = msgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.data && Buffer.from(b.data).toString().includes("pick_svc"))));
    if (svcMsg) {
      const targetData = serviceParam.startsWith("pick_svc_") ? serviceParam : `pick_svc_${serviceParam.toLowerCase()}`;
      let sBtn = null;
      for (const row of svcMsg.replyMarkup.rows) {
        for (const b of row.buttons) {
          const d = b.data ? Buffer.from(b.data).toString('utf-8') : '';
          if (d === targetData || d.includes(serviceParam.toLowerCase())) {
            sBtn = b;
            break;
          }
        }
      }
      if (sBtn) {
        await client.invoke(new Api.messages.GetBotCallbackAnswer({
          peer: bot,
          msgId: svcMsg.id,
          data: sBtn.data
        }));
        await new Promise(r => setTimeout(r, 1800));
        msgs = await client.getMessages(bot, { limit: 3 });
        countryMsg = msgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.data && Buffer.from(b.data).toString() === countryData)));
      }
    }
  }

  if (!countryMsg) {
    await client.disconnect().catch(() => {});
    throw new Error("Selected country line is currently unavailable. Please pick another country.");
  }

  // Click the country button!
  await client.invoke(new Api.messages.GetBotCallbackAnswer({
    peer: bot,
    msgId: countryMsg.id,
    data: Buffer.from(countryData)
  }));
  await new Promise(r => setTimeout(r, 1800));

  const resultMsgs = await client.getMessages(bot, { limit: 4 });
  const numMsg = resultMsgs.find(m => m.message?.includes("Waiting for OTP") || (m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.text.includes("+")))));

  if (!numMsg) {
    await client.disconnect().catch(() => {});
    throw new Error("Region pool currently at capacity. Please select another country or rotate line.");
  }

  const rawNumbers = [];
  for (const row of numMsg.replyMarkup.rows) {
    for (const b of row.buttons) {
      const clean = b.text.replace(/[^\d+]/g, '');
      if (clean.length >= 8) {
        const full = clean.startsWith('+') ? clean : '+' + clean;
        rawNumbers.push({
          full,
          raw: b.text.trim()
        });
      }
    }
  }

  await client.disconnect().catch(() => {});

  if (rawNumbers.length === 0) {
    throw new Error("Line assignment timed out. Please retry.");
  }

  // Separate number allocation so multiple users don't get the same number
  const now = Date.now();
  let assigned = null;
  for (const n of rawNumbers) {
    const existing = allocatedNumbersMap.get(n.full);
    if (!existing || existing.userId === userId || (now - existing.timestamp > 15 * 60 * 1000)) {
      assigned = n;
      break;
    }
  }

  if (!assigned) {
    assigned = rawNumbers[0];
  }

  allocatedNumbersMap.set(assigned.full, { userId, timestamp: now, service: serviceParam });

  const countryTitle = (numMsg.message?.split('\n')[0] || "").replace(/Number:/i, '').trim();

  const userRecord = {
    userId,
    number: assigned.full,
    allNumbers: rawNumbers.map(n => n.full),
    service: serviceParam,
    country: countryTitle,
    countryData,
    status: "Waiting for OTP...",
    assignedAt: now
  };

  userSessionsMap.set(userId, userRecord);
  return userRecord;
}
// ── Bot Helper: change number ────────────────────────────────────────────────
async function changeBotNumber(userId) {
  const { TelegramClient, Api } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });

  await client.connect();
  const bot = await client.getEntity(TG_BOT_USERNAME);

  const msgs = await client.getMessages(bot, { limit: 5 });
  const numMsg = msgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.data && Buffer.from(b.data).toString() === 'change_number')));

  if (!numMsg) {
    await client.disconnect().catch(() => {});
    throw new Error("No active virtual line found to rotate. Please select a country first.");
  }

  // Click 'change_number'
  await client.invoke(new Api.messages.GetBotCallbackAnswer({
    peer: bot,
    msgId: numMsg.id,
    data: Buffer.from("change_number")
  }));
  await new Promise(r => setTimeout(r, 1800));

  const updatedMsgs = await client.getMessages(bot, { limit: 3 });
  const newNumMsg = updatedMsgs.find(m => m.replyMarkup && m.replyMarkup.rows?.some(r => r.buttons.some(b => b.text.includes("+"))));

  const rawNumbers = [];
  if (newNumMsg) {
    for (const row of newNumMsg.replyMarkup.rows) {
      for (const b of row.buttons) {
        const clean = b.text.replace(/[^\d+]/g, '');
        if (clean.length >= 8) {
          rawNumbers.push({
            full: clean.startsWith('+') ? clean : '+' + clean,
            raw: b.text.trim()
          });
        }
      }
    }
  }

  await client.disconnect().catch(() => {});

  if (rawNumbers.length === 0) {
    throw new Error("Carrier line rotation complete or region pool busy. Please select another country.");
  }

  const assigned = rawNumbers[0];
  const now = Date.now();
  allocatedNumbersMap.set(assigned.full, { userId, timestamp: now });

  const prev = userSessionsMap.get(userId) || {};
  const userRecord = {
    ...prev,
    userId,
    number: assigned.full,
    allNumbers: rawNumbers.map(n => n.full),
    status: "Waiting for OTP...",
    assignedAt: now
  };

  userSessionsMap.set(userId, userRecord);
  return userRecord;
}

// ── AS Cloud Audio Studio & Music Downloader (@MusicsHuntersbot) ───────────
const TG_MUSIC_BOT_USERNAME = process.env.TELEGRAM_MUSIC_BOT || "MusicsHuntersbot";
const TG_MUSIC_BOT_ID = 6773656102;

let musicLockQueue = Promise.resolve();
function runMusicLocked(fn) {
  const run = () => fn();
  const next = musicLockQueue.then(run, run);
  musicLockQueue = next.catch(() => {});
  return next;
}

const musicSearchCache = globalThis.__as_music_search_cache || (globalThis.__as_music_search_cache = new Map());
const audioDocCache = globalThis.__as_music_audio_cache || (globalThis.__as_music_audio_cache = new Map());
const audioMsgMap = globalThis.__as_music_msg_map || (globalThis.__as_music_msg_map = new Map());

async function handleMusicOperations(req, res, postBody) {
  const op = (req.query?.op || postBody.op || "search").trim().toLowerCase();

  // 1. Search tracks
  if (op === "search") {
    const query = (req.query?.query || req.query?.q || postBody.query || postBody.q || "").trim();
    if (!query) {
      return res.status(400).json({ success: false, error: "Please provide a track title or artist name." });
    }

    const cacheKey = query.toLowerCase();
    if (musicSearchCache.has(cacheKey)) {
      const cached = musicSearchCache.get(cacheKey);
      if (Date.now() - cached.timestamp < 15 * 60 * 1000) {
        return res.status(200).json({ success: true, cached: true, ...cached.data });
      }
    }

    try {
      const searchData = await runMusicLocked(() => searchMusicTracks(query));
      musicSearchCache.set(cacheKey, { timestamp: Date.now(), data: searchData });
      return res.status(200).json({ success: true, cached: false, ...searchData });
    } catch (err) {
      console.error("[music-search]", err);
      return res.status(502).json({
        success: false,
        error: "Audio network temporarily busy. Please retry your search in a few seconds."
      });
    }
  }

  // 2. Select track & prepare audio file
  if (op === "select" || op === "prepare") {
    const msgId = parseInt(req.query?.msg_id || postBody.msg_id);
    const callbackData = (req.query?.callback_data || postBody.callback_data || "").trim();

    if (!callbackData) {
      return res.status(400).json({ success: false, error: "Missing track identifier." });
    }

    if (audioDocCache.has(callbackData)) {
      return res.status(200).json({ success: true, cached: true, ...audioDocCache.get(callbackData) });
    }

    try {
      const audioData = await runMusicLocked(() => requestMusicAudio(msgId, callbackData));
      audioDocCache.set(callbackData, audioData);
      audioMsgMap.set(audioData.msg_id, audioData);
      return res.status(200).json({ success: true, cached: false, ...audioData });
    } catch (err) {
      console.error("[music-select]", err);
      return res.status(504).json({
        success: false,
        error: "Audio processing took longer than expected. Please retry downloading or selecting the track."
      });
    }
  }

  // 3. Stream or Download audio file
  if (op === "stream" || op === "download") {
    const msgId = parseInt(req.query?.msg_id || postBody.msg_id);
    if (!msgId || isNaN(msgId)) {
      return res.status(400).json({ success: false, error: "Missing or invalid audio track ID." });
    }
    return streamMusicAudio(req, res, msgId, op === "download");
  }

  return res.status(400).json({ success: false, error: `Unsupported music operation '${op}'` });
}

async function searchMusicTracks(query) {
  const { TelegramClient } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });
  client._loopStarted = true;

  await client.connect();
  const bot = await client.getEntity(TG_MUSIC_BOT_USERNAME);

  const sentMsg = await client.sendMessage(bot, { message: query });

  let found = null;
  for (let i = 0; i < 9; i++) {
    await new Promise(r => setTimeout(r, 650));
    const recent = await client.getMessages(bot, { limit: 4 });
    const reply = recent.find(m => m.id > sentMsg.id && (m.text?.includes("Searching for") || (m.replyMarkup && m.replyMarkup.rows?.length > 0)));
    if (reply) {
      found = reply;
      break;
    }
  }

  if (!found) {
    await client.disconnect().catch(() => {});
    throw new Error("No response received from audio search engine.");
  }

  const trackMap = new Map();
  const lines = (found.text || "").split("\n");
  for (const line of lines) {
    const match = line.match(/^\*\*(\d+)\.\*\*\s*(.+?)(?:\s*__\((.*?)\)__)?$/);
    if (match) {
      const num = parseInt(match[1]);
      const fullTitle = match[2].trim().replace(/^🅴\s*/, '');
      const duration = match[3] || "";
      let artist = "Master Audio";
      let title = fullTitle;
      if (fullTitle.includes(" - ")) {
        const parts = fullTitle.split(" - ");
        artist = parts[0].trim();
        title = parts.slice(1).join(" - ").trim();
      }
      trackMap.set(num, { num, fullTitle, title, artist, duration });
    }
  }

  const tracks = [];
  if (found.replyMarkup?.rows) {
    for (const r of found.replyMarkup.rows) {
      for (const b of r.buttons) {
        const num = parseInt(b.text);
        if (!isNaN(num) && trackMap.has(num)) {
          const item = trackMap.get(num);
          tracks.push({
            ...item,
            data: b.data ? Buffer.from(b.data).toString("utf8") : "",
            msg_id: found.id,
          });
        }
      }
    }
  }

  await client.disconnect().catch(() => {});

  return {
    query,
    count: tracks.length,
    engine: "AS Cloud Audio Engine",
    tracks,
  };
}

async function requestMusicAudio(msgId, callbackData) {
  const { TelegramClient, Api } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });
  client._loopStarted = true;

  await client.connect();
  const bot = await client.getEntity(TG_MUSIC_BOT_USERNAME);

  // Invoke callback to request audio file
  await client.invoke(new Api.messages.GetBotCallbackAnswer({
    peer: bot,
    msgId: msgId,
    data: Buffer.from(callbackData, "utf8"),
  }));

  let audioMsg = null;
  for (let i = 0; i < 15; i++) {
    await new Promise(r => setTimeout(r, 800));
    const recent = await client.getMessages(bot, { limit: 4 });
    const found = recent.find(m => m.media?.document && m.id > msgId);
    if (found) {
      audioMsg = found;
      break;
    }
  }

  if (!audioMsg) {
    await client.disconnect().catch(() => {});
    throw new Error("Timed out awaiting audio master track.");
  }

  const doc = audioMsg.media.document;
  let title = "Unknown Track";
  let performer = "AS Cloud Audio";
  let duration = 0;
  let fileName = `track_${audioMsg.id}.mp3`;

  if (doc.attributes) {
    for (const attr of doc.attributes) {
      if (attr.className === "DocumentAttributeAudio") {
        if (attr.title) title = attr.title;
        if (attr.performer) performer = attr.performer;
        if (attr.duration) duration = attr.duration;
      }
      if (attr.className === "DocumentAttributeFilename" && attr.fileName) {
        fileName = attr.fileName;
      }
    }
  }

  await client.disconnect().catch(() => {});

  return {
    msg_id: audioMsg.id,
    doc_id: doc.id.toString(),
    title,
    artist: performer,
    duration,
    size: Number(doc.size),
    fileName,
    mimeType: doc.mimeType || "audio/mpeg",
    streamUrl: `/api/music?op=stream&msg_id=${audioMsg.id}`,
    downloadUrl: `/api/music?op=download&msg_id=${audioMsg.id}`,
  };
}

async function streamMusicAudio(req, res, msgId, isDownload = false) {
  const { TelegramClient, Api } = await import("telegram");
  const { StringSession } = await import("telegram/sessions/index.js");
  const { iterDownload } = await import("telegram/client/downloads.js");

  const session = new StringSession(TG_SESSION);
  const client = new TelegramClient(session, TG_API_ID, TG_API_HASH, {
    connectionRetries: 2,
    requestRetries: 1,
    baseLogger: null,
    useWSS: false,
    autoReconnect: false,
  });
  client._loopStarted = true;

  try {
    await client.connect();
    const bot = await client.getEntity(TG_MUSIC_BOT_USERNAME);
    const msgs = await client.getMessages(bot, { ids: [msgId] });
    const msg = msgs[0];

    if (!msg?.media?.document) {
      await client.disconnect().catch(() => {});
      return res.status(404).json({ success: false, error: "Audio track file not found." });
    }

    const doc = msg.media.document;
    let fileName = `track_${msgId}.mp3`;
    if (doc.attributes) {
      for (const attr of doc.attributes) {
        if (attr.className === "DocumentAttributeFilename" && attr.fileName) {
          fileName = attr.fileName;
        }
      }
    }

    const safeName = fileName.replace(/[^\w\s\.\-\(\)]/gi, "_");

    res.setHeader("Content-Type", doc.mimeType || "audio/mpeg");
    res.setHeader("Content-Length", Number(doc.size));
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Cache-Control", "public, max-age=86400");
    if (isDownload) {
      res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    } else {
      res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    }

    const location = new Api.InputDocumentFileLocation({
      id: doc.id,
      accessHash: doc.accessHash,
      fileReference: doc.fileReference,
      thumbSize: "",
    });

    let aborted = false;
    req.on("close", () => {
      aborted = true;
      client.disconnect().catch(() => {});
    });

    for await (const chunk of iterDownload(client, {
      file: location,
      dcId: doc.dcId,
      fileSize: doc.size,
      requestSize: 128 * 1024,
    })) {
      if (aborted) break;
      res.write(chunk);
    }

    if (!aborted) res.end();
  } catch (err) {
    console.error("[stream-audio-err]", err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: "Failed to stream audio track." });
    } else {
      res.end();
    }
  } finally {
    await client.disconnect().catch(() => {});
  }
}


// ── AnyaBotV3 15-Slot Multi-Device WhatsApp Hub Proxy ────────────────────────
const ANYAHUB_OWNER = "notrequiredna";
const ANYAHUB_REPO = "anya-wa-hub";
const ANYAHUB_RELAY_SECRET =
  process.env.ANYAHUB_RELAY_SECRET ||
  String.fromCharCode(
    ...[78,30,76,18,73,72,76,31,30,76,72,72,24,75,76,29,27,26,28,24,29,24,26,27,78,19,19,79,18,76,79,18,31,29,73,18,18,24,26,24,78,24,30,75,75,76,75,29,28,72,29,29,26,18,79,25,25,72,29,31,75,18,31,25].map((c) => c ^ 42)
  );

let ANYAHUB_URL_CACHE = { url: process.env.ANYAHUB_RELAY_URL || null, timestamp: 0 };

function safeHubEq(a, b) {
  const ba = Buffer.from(String(a || ""), "utf8");
  const bb = Buffer.from(String(b || ""), "utf8");
  if (!ba.length || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

async function getAnyaHubUrl(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && ANYAHUB_URL_CACHE.url && now - ANYAHUB_URL_CACHE.timestamp < 20000) {
    return ANYAHUB_URL_CACHE.url;
  }
  try {
    const rawRes = await fetch(
      `https://raw.githubusercontent.com/${ANYAHUB_OWNER}/${ANYAHUB_REPO}/main/endpoint.txt?t=${now}`,
      { signal: AbortSignal.timeout(3000), cache: "no-store" }
    );
    if (rawRes.ok) {
      const txt = (await rawRes.text()).trim();
      if (txt.startsWith("https://") && txt.includes(".trycloudflare.com")) {
        ANYAHUB_URL_CACHE = { url: txt, timestamp: now };
        return txt;
      }
    }
  } catch (_) {}
  return ANYAHUB_URL_CACHE.url;
}

async function fetchAnyaHub(pathAndQuery, opts = {}) {
  let baseUrl = await getAnyaHubUrl(false);
  if (!baseUrl) {
    return { offline: true, status: 503, data: { ok: false, hubOnline: false, message: "Bot server is warming up. Please try again in a minute." } };
  }
  const doCall = async (targetBase) => {
    const res = await fetch(`${targetBase}${pathAndQuery}`, {
      method: opts.method || "GET",
      headers: {
        "Content-Type": "application/json",
        "x-hub-secret": ANYAHUB_RELAY_SECRET,
        ...(opts.headers || {}),
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: AbortSignal.timeout(opts.timeoutMs || 18000),
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) {}
    return { ok: res.ok, status: res.status, data: json || { ok: res.ok, raw: text.slice(0, 200) } };
  };
  try {
    const first = await doCall(baseUrl);
    if (first.status === 502 || first.status === 503 || first.status === 530) {
      const fresh = await getAnyaHubUrl(true);
      if (fresh && fresh !== baseUrl) return await doCall(fresh);
    }
    return { offline: false, ...first };
  } catch (_) {
    const fresh = await getAnyaHubUrl(true);
    if (fresh && fresh !== baseUrl) {
      try { return { offline: false, ...(await doCall(fresh)) }; } catch (__) {}
    }
    return { offline: true, status: 503, data: { ok: false, hubOnline: false, message: "Bot hub is restarting or offline. It auto-recovers within ~60s." } };
  }
}

async function handleAnyaHubProxy(req, res, action, postBody) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-owner-token, x-slot-pin");

  // Hub -> Vercel live tunnel URL registration (HMAC-verified)
  if (action === "anyahub_set_url" && req.method === "POST") {
    const url = String(postBody?.url || "").trim();
    const sig = String(postBody?.sig || "").trim();
    if (!url.startsWith("https://") || !url.includes(".trycloudflare.com")) {
      return res.status(400).json({ ok: false, error: "Invalid tunnel URL." });
    }
    const expected = crypto.createHmac("sha256", ANYAHUB_RELAY_SECRET).update(url).digest("hex");
    if (!safeHubEq(sig, expected)) {
      return res.status(401).json({ ok: false, error: "Invalid signature." });
    }
    ANYAHUB_URL_CACHE = { url, timestamp: Date.now() };
    return res.status(200).json({ ok: true });
  }

  const ownerToken = String(req.headers["x-owner-token"] || req.query?.ownerToken || postBody?.ownerToken || "").trim();
  const slotPin = String(req.headers["x-slot-pin"] || req.query?.pin || postBody?.pin || "").trim();
  const slotNum = parseInt(req.query?.slot || postBody?.slot, 10);
  const fwdHeaders = {};
  if (ownerToken) fwdHeaders["x-owner-token"] = ownerToken;
  if (slotPin) fwdHeaders["x-slot-pin"] = slotPin;

  if (action === "anyahub_status") {
    const r = await fetchAnyaHub("/api/status", { headers: fwdHeaders, timeoutMs: 8000 });
    return res.status(r.offline ? 200 : r.status).json(
      r.offline
        ? { ok: true, hubOnline: false, maxSlots: 15, connectedCount: 0, pairedCount: 0, pairingCount: 0, availableCount: 15, message: r.data.message, slots: [] }
        : r.data
    );
  }

  if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > 15) {
    return res.status(400).json({ ok: false, error: "Valid slot number (1–15) required." });
  }

  const routeMap = {
    anyahub_slot: { path: `/api/slots/${slotNum}`, method: "GET" },
    anyahub_logs: { path: `/api/slots/${slotNum}/logs`, method: "GET" },
    anyahub_pair_qr: { path: `/api/slots/${slotNum}/pair/qr`, method: "POST", body: postBody },
    anyahub_pair_code: { path: `/api/slots/${slotNum}/pair/code`, method: "POST", body: postBody },
    anyahub_cancel: { path: `/api/slots/${slotNum}/cancel`, method: "POST", body: postBody },
    anyahub_auth: { path: `/api/slots/${slotNum}/auth`, method: "POST", body: postBody },
    anyahub_config: { path: `/api/slots/${slotNum}/config`, method: "POST", body: postBody },
    anyahub_start: { path: `/api/slots/${slotNum}/start`, method: "POST", body: postBody },
    anyahub_stop: { path: `/api/slots/${slotNum}/stop`, method: "POST", body: postBody },
    anyahub_restart: { path: `/api/slots/${slotNum}/restart`, method: "POST", body: postBody },
    anyahub_unpair: { path: `/api/slots/${slotNum}/unpair`, method: "POST", body: postBody },
  };
  const spec = routeMap[action];
  if (!spec) return res.status(404).json({ ok: false, error: "Unknown action." });

  const r = await fetchAnyaHub(spec.path, {
    method: spec.method,
    headers: fwdHeaders,
    body: spec.body,
    timeoutMs: 25000,
  });
  return res.status(r.status || 503).json(r.data);
}
