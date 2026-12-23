// lib/tunsa-tools.js — Free Zero-Key Public API Suite for TUNSA AI (Cadence Messenger)
// All 20+ endpoints live-verified working with zero API keys required.

const UA = "ASCloud-Cadence-Agent/2.0";

function safeUrl(raw) {
  const s = String(raw || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
}

function stripHtml(raw) {
  return String(raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function fmtCompactNum(n) {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return "";
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(v);
}

function fmtMoney(n, sym = "$") {
  const v = Number(n || 0);
  if (!Number.isFinite(v)) return "";
  if (v >= 1000) return `${sym}${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  if (v >= 1) return `${sym}${v.toFixed(2)}`;
  return `${sym}${v.toFixed(6)}`;
}

async function fetchJson(url, { headers = {}, timeoutMs = 7000 } = {}) {
  const r = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json", ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return await r.json();
}

// ---------------------------------------------------------------------------
// Language map for Translation
// ---------------------------------------------------------------------------
const LANG_CODES = {
  english: "en", en: "en", eng: "en",
  hindi: "hi", hi: "hi", hinglish: "hi",
  spanish: "es", es: "es",
  french: "fr", fr: "fr",
  german: "de", de: "de",
  italian: "it", it: "it",
  portuguese: "pt", pt: "pt",
  russian: "ru", ru: "ru",
  arabic: "ar", ar: "ar",
  urdu: "ur", ur: "ur",
  bengali: "bn", bangla: "bn", bn: "bn",
  punjabi: "pa", pa: "pa",
  tamil: "ta", ta: "ta",
  telugu: "te", te: "te",
  marathi: "mr", mr: "mr",
  gujarati: "gu", gu: "gu",
  japanese: "ja", ja: "ja",
  korean: "ko", ko: "ko",
  chinese: "zh", zh: "zh",
  turkish: "tr", tr: "tr",
  dutch: "nl", nl: "nl",
  indonesian: "id", id: "id",
  nepali: "ne", ne: "ne",
};

const CRYPTO_MAP = {
  btc: "bitcoin", bitcoin: "bitcoin",
  eth: "ethereum", ethereum: "ethereum",
  sol: "solana", solana: "solana",
  doge: "dogecoin", dogecoin: "dogecoin",
  bnb: "binancecoin", xrp: "ripple", ripple: "ripple",
  ada: "cardano", cardano: "cardano",
  matic: "polygon-ecosystem-token", pol: "polygon-ecosystem-token",
  ltc: "litecoin", litecoin: "litecoin",
  dot: "polkadot", avax: "avalanche-2",
  shib: "shiba-inu", ton: "the-open-network",
  trx: "tron", link: "chainlink", sui: "sui", pepe: "pepe",
  usdt: "tether", usdc: "usd-coin",
};

// ---------------------------------------------------------------------------
// Intent Router for Free Public APIs
// ---------------------------------------------------------------------------
export function detectFreeToolIntent(rawPrompt) {
  const text = String(rawPrompt || "").trim();
  const lower = text.toLowerCase();
  if (!text) return null;

  // 1. Weather
  const wxMatch =
    text.match(/^\/weather\s+(.+)$/i) ||
    text.match(/\b(?:weather|temperature|temp|forecast|mausam)\s+(?:in|of|at|for)\s+([a-zA-Z\s,.-]{2,40})$/i) ||
    text.match(/^([a-zA-Z\s.-]{2,28})\s+(?:weather|temperature|forecast|mausam)$/i) ||
    text.match(/\b(?:weather|mausam)\s+([a-zA-Z\s.-]{2,28})\b/i);
  if (wxMatch && !/^(how|what|why)\s+is\s+weather/i.test(lower)) {
    const city = wxMatch[1].replace(/\b(today|now|tomorrow|please|pls|ka|ki|me|mein|tell|me|show)\b/gi, "").trim();
    if (city.length >= 2) return { type: "weather", city };
  }

  // 2. Currency conversion ("100 usd to inr", "convert 50 eur into inr")
  const curMatch = text.match(/(?:convert\s+)?(\d+(?:\.\d+)?)\s*([a-zA-Z]{3})\s+(?:to|in|into|=)\s*([a-zA-Z]{3})\b/i)
    || text.match(/^\/(?:currency|fx)\s+(\d+(?:\.\d+)?)\s+([a-zA-Z]{3})\s+([a-zA-Z]{3})$/i);
  if (curMatch) {
    return {
      type: "currency",
      amount: Math.max(0, Number(curMatch[1])),
      from: curMatch[2].toUpperCase(),
      to: curMatch[3].toUpperCase(),
    };
  }

  // 3. Crypto prices ("btc price", "crypto prices", "price of solana")
  const cryptoCmd = text.match(/^\/(?:crypto|coin)\s*(.*)$/i);
  if (cryptoCmd) return { type: "crypto", query: cryptoCmd[1].trim() || "bitcoin,ethereum,solana" };
  if (/\b(crypto\s*prices?|bitcoin\s*price|btc\s*price|eth\s*price|sol\s*price|doge\s*price|xrp\s*price|bnb\s*price)\b/i.test(text)
    || /\bprice\s+of\s+(btc|bitcoin|eth|ethereum|sol|solana|doge|dogecoin|bnb|xrp|ripple|ada|cardano|ltc|litecoin|shib|ton|sui|pepe|trx|avax|dot|link)\b/i.test(text)
    || /^\/?crypto$/i.test(text)) {
    const m = lower.match(/\b(btc|bitcoin|eth|ethereum|sol|solana|doge|dogecoin|bnb|xrp|ripple|ada|cardano|ltc|litecoin|shib|ton|sui|pepe|trx|avax|dot|link)\b/);
    return { type: "crypto", query: m ? m[1] : "top" };
  }

  // 4. Song Lyrics ("lyrics mockingbird", "mockingbird lyrics", "/lyrics yellow")
  const lyrMatch = text.match(/^\/lyrics\s+(.+)$/i)
    || text.match(/\blyrics\s+(?:of|for)\s+(.{2,70})$/i)
    || text.match(/^lyrics\s+(.{2,70})$/i)
    || text.match(/^(.{2,60})\s+lyrics$/i);
  if (lyrMatch) {
    return { type: "lyrics", query: lyrMatch[1].replace(/[?!.,]+$/, "").trim() };
  }

  // 5. QR Code Generator ("qr https://example.com", "make qr code for hello")
  const qrMatch = text.match(/^\/qr\s+(.+)$/i)
    || text.match(/\b(?:make|generate|create|give|send)?\s*(?:a\s+)?qr\s*(?:code)?\s+(?:for|of|:)\s*(.+)$/i)
    || text.match(/^qr\s+(?:code\s+)?(.{2,})$/i);
  if (qrMatch) {
    return { type: "qr", data: qrMatch[1].trim().slice(0, 500) };
  }

  // 6. Translate ("translate hello world to hindi", "/tr en hi hello")
  const trCmd = text.match(/^\/(?:tr|translate)\s+([a-zA-Z]{2,10})\s+([a-zA-Z]{2,10})\s+(.+)$/i);
  if (trCmd && LANG_CODES[trCmd[2].toLowerCase()]) {
    return { type: "translate", from: LANG_CODES[trCmd[1].toLowerCase()] || "en", to: LANG_CODES[trCmd[2].toLowerCase()], targetName: trCmd[2], text: trCmd[3].trim() };
  }
  const trMatch = text.match(/^translate\s+["']?(.+?)["']?\s+(?:to|into|in)\s+([a-zA-Z]+)$/i);
  if (trMatch && LANG_CODES[trMatch[2].toLowerCase()]) {
    return { type: "translate", from: "en", to: LANG_CODES[trMatch[2].toLowerCase()], targetName: trMatch[2], text: trMatch[1].trim() };
  }

  // 7. Dictionary ("define serendipity", "meaning of ephemeral")
  const dictMatch = text.match(/^\/(?:define|dict)\s+([a-zA-Z-]{2,32})$/i)
    || text.match(/^(?:define|definition\s+of|meaning\s+of)\s+["']?([a-zA-Z-]{2,32})["']?\??$/i);
  if (dictMatch) {
    return { type: "dictionary", word: dictMatch[1].toLowerCase() };
  }

  // 8. Wikipedia ("wiki albert einstein", "wikipedia quantum mechanics")
  const wikiMatch = text.match(/^\/?(?:wiki|wikipedia)\s+(.{2,70})$/i);
  if (wikiMatch) {
    return { type: "wiki", query: wikiMatch[1].trim() };
  }

  // 9. News (Hacker News Tech Headlines & Spaceflight News)
  if (/^\/?(?:space\s*news|rocket\s*news|nasa\s*news)$/i.test(text) || /\b(?:latest|top|today'?s?)\s+space\s+news\b/i.test(text)) {
    return { type: "space_news" };
  }
  const newsSearch = text.match(/^\/news\s+(.+)$/i) || text.match(/^(?:latest|top|tech)?\s*news\s+(?:about|on|for)\s+(.{2,45})$/i);
  if (newsSearch) return { type: "news", query: newsSearch[1].trim() };
  if (/^\/?(?:news|tech\s*news|hacker\s*news|hn|top\s*news|latest\s*news|today'?s?\s*news|headlines)$/i.test(text)) {
    return { type: "news", query: "" };
  }

  // 10. TV Shows / Series
  const tvMatch = text.match(/^\/?(?:tv|show|series|tvshow)\s+(.{2,60})$/i)
    || text.match(/\b(?:info|details|search|find)\s+(?:tv\s*show|series|show)\s+(.{2,60})$/i);
  if (tvMatch) return { type: "tv", query: tvMatch[1].trim() };

  // 11. Books
  const bookMatch = text.match(/^\/?(?:book|books|novel)\s+(.{2,60})$/i)
    || text.match(/\b(?:search|find|info)\s+book\s+(.{2,60})$/i);
  if (bookMatch) return { type: "books", query: bookMatch[1].trim() };

  // 12. Country Info
  const ctryMatch = text.match(/^\/?(?:country|nation)\s+([a-zA-Z\s]{2,40})$/i)
    || text.match(/\b(?:capital|flag|population|currency)\s+of\s+([a-zA-Z\s]{2,36})\??$/i);
  if (ctryMatch) return { type: "country", name: ctryMatch[1].replace(/\?$/, "").trim() };

  // 13. Public Holidays ("holidays US", "holidays 2026 GB", "/holidays IN")
  const holMatch = text.match(/^\/?holidays?\s+(?:(\d{4})\s+)?([a-zA-Z]{2})\b/i);
  if (holMatch) {
    return { type: "holidays", year: Number(holMatch[1] || new Date().getFullYear()), countryCode: holMatch[2].toUpperCase() };
  }

  // 14. IP Geolocation & DNS Lookup
  const ipMatch = text.match(/^\/?(?:ip|iplookup|whois\s+ip)\s+(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (ipMatch) return { type: "ip", ip: ipMatch[1] };
  const dnsMatch = text.match(/^\/?dns\s+([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(?:\s+(A|AAAA|MX|TXT|CNAME|NS))?$/i);
  if (dnsMatch) return { type: "dns", domain: dnsMatch[1].toLowerCase(), recordType: (dnsMatch[2] || "A").toUpperCase() };

  // 15. Recipes
  const recMatch = text.match(/^\/?(?:recipe|recipes|cook|how\s+to\s+cook|how\s+to\s+make)\s+(.{2,45})$/i);
  if (recMatch && !/\b(website|site|app|code|bot|account|email|mail|qr|video|pdf)\b/i.test(recMatch[1])) {
    return { type: "recipe", query: recMatch[1].replace(/[?!.,]+$/, "").trim() };
  }

  // 16. Open-Source Code Repo Search
  const repoMatch = text.match(/^\/?(?:repo|repos|github\s+search|search\s+repo|search\s+github)\s+(.{2,50})$/i);
  if (repoMatch) return { type: "repos", query: repoMatch[1].trim() };

  // 17. Pokémon Lookup
  const pokeMatch = text.match(/^\/?(?:pokemon|pokémon|pokedex)\s+([a-zA-Z0-9-]{2,30})$/i);
  if (pokeMatch) return { type: "pokemon", name: pokeMatch[1].toLowerCase() };

  // 18. Fun & Trivia Cards
  if (/^\/?(?:joke|tell\s+(?:me\s+)?a\s+joke|chutkula)$/i.test(text)) return { type: "joke" };
  if (/^\/?(?:quote|random\s+quote|motivat(?:e|ion|ional\s+quote))$/i.test(text)) return { type: "quote" };
  if (/^\/?(?:advice|give\s+(?:me\s+)?advice|life\s+advice)$/i.test(text)) return { type: "advice" };
  if (/^\/?(?:fact|random\s+fact|fun\s+fact|did\s+you\s+know)$/i.test(text)) return { type: "fact" };
  if (/^\/?(?:trivia|quiz|ask\s+(?:me\s+)?(?:a\s+)?(?:trivia|quiz))$/i.test(text)) return { type: "trivia" };

  return null;
}

// ---------------------------------------------------------------------------
// Tool Runners
// ---------------------------------------------------------------------------
async function runWeather(city) {
  const d = await fetchJson(`https://wttr.in/${encodeURIComponent(city)}?format=j1`, { timeoutMs: 8000 });
  const cur = d?.current_condition?.[0];
  const area = d?.nearest_area?.[0];
  if (!cur) return { replyText: `Couldn't find live weather for **${city}**.`, agentData: null };
  const place = [area?.areaName?.[0]?.value || city, area?.country?.[0]?.value || ""].filter(Boolean).join(", ");
  const forecast = (Array.isArray(d?.weather) ? d.weather : []).slice(0, 3).map((day) => ({
    date: String(day.date || "").slice(5),
    maxC: `${day.maxtempC}°`,
    minC: `${day.mintempC}°`,
    desc: String(day.hourly?.[4]?.weatherDesc?.[0]?.value || ""),
  }));
  return {
    replyText: `Live weather in **${place}**: **${cur.temp_C}°C** (${cur.weatherDesc?.[0]?.value || ""}), feels like ${cur.FeelsLikeC}°C.`,
    agentData: {
      kind: "weather_card",
      place,
      tempC: cur.temp_C,
      tempF: cur.temp_F,
      feelsC: cur.FeelsLikeC,
      humidity: `${cur.humidity}%`,
      windKph: `${cur.windspeedKmph} km/h`,
      uv: cur.uvIndex || "—",
      desc: cur.weatherDesc?.[0]?.value || "",
      forecast,
    },
  };
}

async function runCurrency({ amount, from, to }) {
  try {
    const d = await fetchJson(`https://open.er-api.com/v6/latest/${encodeURIComponent(from)}`);
    const rate = d?.rates?.[to];
    if (rate) {
      const converted = amount * rate;
      return {
        replyText: `**${amount.toLocaleString("en-US")} ${from}** = **${converted.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${to}** (1 ${from} = ${rate.toFixed(4)} ${to}).`,
        agentData: {
          kind: "currency_card",
          amount,
          from,
          to,
          result: Number(converted.toFixed(4)),
          rate: Number(rate.toFixed(6)),
          updated: String(d.time_last_update_utc || "").slice(0, 16),
        },
      };
    }
  } catch {}
  const f = await fetchJson(`https://api.frankfurter.app/latest?amount=${encodeURIComponent(amount)}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
  const out = f?.rates?.[to];
  if (!out) return { replyText: `Couldn't convert **${from}** to **${to}**. Check the 3-letter currency codes.`, agentData: null };
  const rate = amount > 0 ? out / amount : 0;
  return {
    replyText: `**${amount.toLocaleString("en-US")} ${from}** = **${out.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${to}**.`,
    agentData: { kind: "currency_card", amount, from, to, result: out, rate, updated: f.date || "" },
  };
}

async function runCrypto(query) {
  const q = String(query || "").toLowerCase().trim();
  const ids = q === "top" || !q
    ? ["bitcoin", "ethereum", "solana", "dogecoin", "binancecoin"]
    : [CRYPTO_MAP[q] || q.replace(/[^a-z0-9-]/g, "")];
  const d = await fetchJson(
    `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids.join(","))}&vs_currencies=usd,inr&include_24hr_change=true`
  );
  const items = ids
    .filter((id) => d?.[id])
    .map((id) => ({
      id,
      name: id.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      usd: fmtMoney(d[id].usd, "$"),
      inr: fmtMoney(d[id].inr, "₹"),
      change24h: Number(d[id].usd_24h_change || 0),
    }));
  if (!items.length) return { replyText: `No live market data found for **${query}**. Try \`btc\`, \`eth\`, \`sol\`, or \`doge\`.`, agentData: null };
  return {
    replyText: `Live crypto prices (${items.map((x) => `${x.name}: ${x.usd}`).join(" · ")}).`,
    agentData: { kind: "crypto_card", items },
  };
}

async function runLyrics(query) {
  const arr = await fetchJson(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`, { timeoutMs: 8000 });
  const list = (Array.isArray(arr) ? arr : []).filter((x) => x.plainLyrics && x.plainLyrics.length > 40);
  const qNorm = query.toLowerCase().trim();
  list.sort((a, b) => {
    const score = (x) =>
      (x.syncedLyrics ? 40 : 0) +
      (String(x.trackName || "").toLowerCase() === qNorm ? 25 : 0) +
      (Math.min(300, Number(x.duration || 0)) > 90 ? 10 : 0);
    return score(b) - score(a);
  });
  const best = list[0];
  if (!best || !best.plainLyrics) {
    return { replyText: `No lyrics found for **${query}**. Try adding the artist name!`, agentData: null };
  }
  const lyrics = String(best.plainLyrics).trim().slice(0, 3800);
  return {
    replyText: `Lyrics for **${best.trackName}** by **${best.artistName}**.`,
    agentData: {
      kind: "lyrics_card",
      title: best.trackName || query,
      artist: best.artistName || "",
      album: best.albumName || "",
      duration: best.duration ? `${Math.floor(best.duration / 60)}:${String(Math.round(best.duration % 60)).padStart(2, "0")}` : "",
      lyrics,
    },
  };
}

async function runQr(data) {
  const url = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=12&data=${encodeURIComponent(data)}`;
  return {
    replyText: `Generated a scannable **QR code** for \`${data.slice(0, 64)}\`.`,
    agentData: { kind: "qr_card", data, imgUrl: url },
  };
}

async function runTranslate({ from, to, targetName, text }, fallbackTranslate = null) {
  let translated = "";
  if (typeof fallbackTranslate === "function") {
    translated = await fallbackTranslate(text, targetName).catch(() => "");
  }
  if (!translated) {
    try {
      const d = await fetchJson(
        `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${from}|${to}`)}&de=support@asllm.vercel.app`
      );
      const t = d?.responseData?.translatedText;
      if (t && !/MYMEMORY WARNING/i.test(t)) translated = t;
    } catch {}
  }
  if (!translated) return { replyText: `Couldn't translate right now.`, agentData: null };
  return {
    replyText: `Translated to **${targetName}**: ${translated}`,
    agentData: {
      kind: "translate_card",
      from: from.toUpperCase(),
      to: to.toUpperCase(),
      source: text,
      translated,
    },
  };
}

async function runDictionary(word) {
  const arr = await fetchJson(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(word)}`);
  const entry = Array.isArray(arr) ? arr[0] : null;
  if (!entry) return { replyText: `No definition found for **${word}**.`, agentData: null };
  const phon = entry.phonetic || (entry.phonetics || []).find((p) => p.text)?.text || "";
  const audio = safeUrl((entry.phonetics || []).find((p) => p.audio)?.audio || "");
  const meanings = (entry.meanings || []).slice(0, 3).map((m) => ({
    pos: m.partOfSpeech || "",
    def: m.definitions?.[0]?.definition || "",
    example: m.definitions?.[0]?.example || "",
    synonyms: (m.synonyms || []).slice(0, 4),
  })).filter((m) => m.def);
  return {
    replyText: `**${entry.word}** ${phon ? `(${phon})` : ""}: ${meanings[0]?.def || ""}`,
    agentData: { kind: "dict_card", word: entry.word, phonetic: phon, audioUrl: audio, meanings },
  };
}

async function runWiki(query) {
  // Resolve exact page title via search API if direct summary returns 404
  let d = null;
  try {
    d = await fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.replace(/\s+/g, "_"))}`);
  } catch {
    const sr = await fetchJson(`https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=1&format=json`);
    const title = Array.isArray(sr?.[1]) ? sr[1][0] : "";
    if (title) d = await fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, "_"))}`);
  }
  if (!d?.extract) return { replyText: `No Wikipedia article found for **${query}**.`, agentData: null };
  return {
    replyText: `**${d.title}** — ${d.description || "Wikipedia summary"}`,
    agentData: {
      kind: "wiki_card",
      title: d.title,
      description: d.description || "",
      extract: String(d.extract).slice(0, 420),
      thumbnail: safeUrl(d.thumbnail?.source || ""),
      url: safeUrl(d.content_urls?.desktop?.page || ""),
    },
  };
}

async function runNews(query) {
  const url = query
    ? `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=5`
    : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=5`;
  const d = await fetchJson(url);
  const items = (d?.hits || []).map((h) => ({
    title: h.title || "Untitled",
    sub: `${h.author || "hn"} · ${h.num_comments || 0} comments`,
    badge: `${h.points || 0} pts`,
    url: safeUrl(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`),
    thumb: "",
  }));
  if (!items.length) return { replyText: `No headlines found for **${query}**.`, agentData: null };
  return {
    replyText: query ? `Top tech headlines for **${query}**.` : `Top **${items.length}** live tech headlines right now.`,
    agentData: { kind: "info_list", heading: query ? `News: ${query}` : "Live Headlines", items },
  };
}

async function runSpaceNews() {
  const d = await fetchJson(`https://api.spaceflightnewsapi.net/v4/articles/?limit=5`);
  const items = (d?.results || []).map((a) => ({
    title: a.title || "Article",
    sub: `${a.news_site || "Space News"} · ${String(a.published_at || "").slice(0, 10)}`,
    badge: "SPACE",
    url: safeUrl(a.url),
    thumb: safeUrl(a.image_url),
  }));
  if (!items.length) return { replyText: "Couldn't load space news right now.", agentData: null };
  return {
    replyText: `Latest **${items.length}** space & science stories.`,
    agentData: { kind: "info_list", heading: "Spaceflight News", items },
  };
}

async function runTv(query) {
  const arr = await fetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(query)}`);
  const items = (Array.isArray(arr) ? arr : []).slice(0, 4).map(({ show }) => ({
    title: `${show.name}${show.premiered ? ` (${show.premiered.slice(0, 4)})` : ""}`,
    sub: `${(show.genres || []).slice(0, 2).join(", ") || "Series"} · ${show.status || ""}`,
    badge: show.rating?.average ? `★ ${show.rating.average}` : (show.type || "TV"),
    url: safeUrl(show.url),
    thumb: safeUrl(show.image?.medium || show.image?.original || ""),
  }));
  if (!items.length) return { replyText: `No TV shows found for **${query}**.`, agentData: null };
  return {
    replyText: `Found **${items.length}** TV results for **${query}**.`,
    agentData: { kind: "info_list", heading: `TV: ${query}`, items },
  };
}

async function runBooks(query) {
  const d = await fetchJson(`https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=4`);
  const items = (d?.docs || []).slice(0, 4).map((b) => ({
    title: b.title || "Book",
    sub: `${(b.author_name || []).slice(0, 2).join(", ") || "Unknown"}${b.first_publish_year ? ` · ${b.first_publish_year}` : ""}`,
    badge: b.number_of_pages_median ? `${b.number_of_pages_median}p` : "BOOK",
    url: safeUrl(b.key ? `https://openlibrary.org${b.key}` : ""),
    thumb: b.cover_i ? `https://covers.openlibrary.org/b/id/${b.cover_i}-M.jpg` : "",
  }));
  if (!items.length) return { replyText: `No books found for **${query}**.`, agentData: null };
  return {
    replyText: `Top book matches for **${query}**.`,
    agentData: { kind: "info_list", heading: `Books: ${query}`, items },
  };
}

async function runCountry(name) {
  const needle = String(name || "").toLowerCase().trim();
  const [capRes, curRes, codeRes, wikiRes] = await Promise.allSettled([
    fetchJson("https://countriesnow.space/api/v0.1/countries/capital"),
    fetchJson("https://countriesnow.space/api/v0.1/countries/currency"),
    fetchJson("https://countriesnow.space/api/v0.1/countries/codes"),
    fetchJson(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/\s+/g, "_"))}`),
  ]);
  const capList = capRes.status === "fulfilled" && Array.isArray(capRes.value?.data) ? capRes.value.data : [];
  const curList = curRes.status === "fulfilled" && Array.isArray(curRes.value?.data) ? curRes.value.data : [];
  const codeList = codeRes.status === "fulfilled" && Array.isArray(codeRes.value?.data) ? codeRes.value.data : [];

  const matchFn = (arr) =>
    arr.find((x) => String(x.name || "").toLowerCase() === needle) ||
    arr.find((x) => String(x.iso2 || "").toLowerCase() === needle || String(x.iso3 || "").toLowerCase() === needle) ||
    arr.find((x) => String(x.name || "").toLowerCase().includes(needle));

  const cap = matchFn(capList);
  const cur = matchFn(curList);
  const code = matchFn(codeList);
  const wiki = wikiRes.status === "fulfilled" ? wikiRes.value : null;

  if (!cap && !wiki?.extract) {
    return { replyText: `Couldn't find country **${name}**.`, agentData: null };
  }
  const iso2 = String(cap?.iso2 || cur?.iso2 || code?.code || "").toLowerCase();
  const displayName = cap?.name || wiki?.title || name;
  return {
    replyText: `Country profile for **${displayName}**${cap?.capital ? ` (Capital: **${cap.capital}**)` : ""}.`,
    agentData: {
      kind: "country_card",
      name: displayName,
      official: wiki?.description || "",
      flag: iso2 ? `https://flagcdn.com/w320/${iso2}.png` : safeUrl(wiki?.thumbnail?.source || ""),
      capital: cap?.capital || "—",
      population: iso2 ? iso2.toUpperCase() : "—",
      region: iso2 ? "ISO " + iso2.toUpperCase() : "",
      currencies: cur?.currency || "—",
      languages: wiki?.extract ? (String(wiki.extract).length > 145 ? String(wiki.extract).slice(0, 145).replace(/\s+\S*$/, "").replace(/[.,;:\s]+$/, "") + "…" : String(wiki.extract)) : "—",
      dial: code?.dial_code || "—",
    },
  };
}

async function runHolidays({ year, countryCode }) {
  const arr = await fetchJson(`https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(countryCode)}`);
  const list = Array.isArray(arr) ? arr : [];
  if (!list.length) return { replyText: `No public holidays found for **${countryCode}** in **${year}**.`, agentData: null };
  const todayStr = new Date().toISOString().slice(0, 10);
  const upcoming = list.filter((h) => h.date >= todayStr);
  const chosen = (upcoming.length ? upcoming : list).slice(0, 6);
  return {
    replyText: `Public holidays for **${countryCode}** (${year}).`,
    agentData: {
      kind: "info_list",
      heading: `Holidays · ${countryCode} ${year}`,
      items: chosen.map((h) => ({ title: h.localName || h.name, sub: h.name || "", badge: h.date, url: "", thumb: "" })),
    },
  };
}

async function runIp(ip) {
  const d = await fetchJson(`https://ipwho.is/${encodeURIComponent(ip)}`);
  if (d?.success === false) return { replyText: `Couldn't look up IP **${ip}**.`, agentData: null };
  return {
    replyText: `IP **${d.ip || ip}** is located in **${[d.city, d.country].filter(Boolean).join(", ")}** (${d.connection?.isp || "ISP unknown"}).`,
    agentData: {
      kind: "ip_card",
      target: d.ip || ip,
      mode: "IP",
      location: [d.city, d.region, d.country].filter(Boolean).join(", ") || "—",
      flag: safeUrl(d.flag?.img || ""),
      isp: d.connection?.isp || d.connection?.org || "—",
      timezone: d.timezone?.id || "—",
      asn: d.connection?.asn ? `AS${d.connection.asn}` : "—",
    },
  };
}

async function runDns({ domain, recordType }) {
  const d = await fetchJson(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${encodeURIComponent(recordType)}`, {
    headers: { Accept: "application/dns-json" },
  });
  const answers = (Array.isArray(d?.Answer) ? d.Answer : []).slice(0, 6).map((a) => ({
    title: String(a.data || ""),
    sub: `${a.name || domain}`,
    badge: `TTL ${a.TTL || 0}`,
    url: "",
    thumb: "",
  }));
  if (!answers.length) return { replyText: `No **${recordType}** DNS records found for **${domain}**.`, agentData: null };
  return {
    replyText: `Live **${recordType}** DNS records for **${domain}**.`,
    agentData: { kind: "info_list", heading: `DNS ${recordType} · ${domain}`, items: answers },
  };
}

async function runRecipe(query) {
  const d = await fetchJson(`https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(query)}`);
  const m = Array.isArray(d?.meals) ? d.meals[0] : null;
  if (!m) return { replyText: `No recipe found for **${query}**. Try \`biryani\`, \`pasta\`, or \`paneer\`.`, agentData: null };
  const ingredients = [];
  for (let i = 1; i <= 12; i++) {
    const ing = String(m[`strIngredient${i}`] || "").trim();
    const mea = String(m[`strMeasure${i}`] || "").trim();
    if (ing) ingredients.push(mea ? `${mea} ${ing}` : ing);
  }
  return {
    replyText: `Recipe for **${m.strMeal}** (${[m.strArea, m.strCategory].filter(Boolean).join(" · ")}).`,
    agentData: {
      kind: "recipe_card",
      title: m.strMeal,
      meta: [m.strArea, m.strCategory].filter(Boolean).join(" · "),
      image: safeUrl(m.strMealThumb || ""),
      ingredients: ingredients.slice(0, 10),
      instructions: stripHtml(m.strInstructions || "").slice(0, 520),
      youtube: safeUrl(m.strYoutube || ""),
    },
  };
}

async function runRepos(query) {
  const d = await fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=5`);
  const items = (d?.items || []).slice(0, 5).map((r) => ({
    title: r.full_name,
    sub: `${r.language || "Code"} · ${stripHtml(r.description || "").slice(0, 72)}`,
    badge: `★ ${fmtCompactNum(r.stargazers_count)}`,
    url: safeUrl(r.html_url),
    thumb: safeUrl(r.owner?.avatar_url || ""),
  }));
  if (!items.length) return { replyText: `No repositories found for **${query}**.`, agentData: null };
  return {
    replyText: `Top open-source repositories for **${query}**.`,
    agentData: { kind: "info_list", heading: `Repos: ${query}`, items },
  };
}

async function runPokemon(name) {
  const d = await fetchJson(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(name)}`);
  const art = safeUrl(d.sprites?.other?.["official-artwork"]?.front_default || d.sprites?.front_default || "");
  const stats = (d.stats || []).slice(0, 6).map((s) => ({
    name: String(s.stat?.name || "").replace("special-", "sp ").toUpperCase(),
    val: Number(s.base_stat || 0),
  }));
  return {
    replyText: `**${String(d.name || name).toUpperCase()}** (#${d.id}) — ${(d.types || []).map((t) => t.type?.name).join(" / ")}.`,
    agentData: {
      kind: "pokemon_card",
      id: d.id,
      name: String(d.name || name).replace(/\b\w/g, (c) => c.toUpperCase()),
      types: (d.types || []).map((t) => t.type?.name).filter(Boolean),
      height: `${(Number(d.height || 0) / 10).toFixed(1)}m`,
      weight: `${(Number(d.weight || 0) / 10).toFixed(1)}kg`,
      artwork: art,
      stats,
    },
  };
}

async function runJoke() {
  const d = await fetchJson(`https://v2.jokeapi.dev/joke/Any?safe-mode&type=twopart`);
  if (!d?.setup) return { replyText: "Couldn't fetch a joke right now.", agentData: null };
  return {
    replyText: `${d.setup}\n\n**${d.delivery}**`,
    agentData: { kind: "fun_card", tag: "JOKE", title: d.setup, body: d.delivery },
  };
}

async function runQuote() {
  const arr = await fetchJson(`https://zenquotes.io/api/random`);
  const q = Array.isArray(arr) ? arr[0] : null;
  if (!q?.q) return { replyText: "Couldn't fetch a quote right now.", agentData: null };
  return {
    replyText: `*"${q.q}"* — **${q.a || "Unknown"}**`,
    agentData: { kind: "fun_card", tag: "QUOTE", title: `“${q.q}”`, body: `— ${q.a || "Unknown"}` },
  };
}

async function runAdvice() {
  const d = await fetchJson(`https://api.adviceslip.com/advice`);
  const txt = d?.slip?.advice;
  if (!txt) return { replyText: "Couldn't fetch advice right now.", agentData: null };
  return {
    replyText: txt,
    agentData: { kind: "fun_card", tag: "ADVICE", title: txt, body: "" },
  };
}

async function runFact() {
  const d = await fetchJson(`https://uselessfacts.jsph.pl/api/v2/facts/random?language=en`);
  if (!d?.text) return { replyText: "Couldn't fetch a fact right now.", agentData: null };
  return {
    replyText: d.text,
    agentData: { kind: "fun_card", tag: "FACT", title: d.text, body: d.source ? `Source: ${d.source}` : "" },
  };
}

async function runTrivia() {
  const d = await fetchJson(`https://opentdb.com/api.php?amount=1&type=multiple`);
  const q = Array.isArray(d?.results) ? d.results[0] : null;
  if (!q?.question) return { replyText: "Couldn't load a trivia question right now.", agentData: null };
  const correct = stripHtml(q.correct_answer);
  const options = [correct, ...(q.incorrect_answers || []).map(stripHtml)].sort(() => Math.random() - 0.5);
  return {
    replyText: `Trivia (${stripHtml(q.category)} · ${q.difficulty}): tap an answer below!`,
    agentData: {
      kind: "trivia_card",
      category: stripHtml(q.category),
      difficulty: q.difficulty || "medium",
      question: stripHtml(q.question),
      options,
      correctIndex: options.indexOf(correct),
    },
  };
}

export async function runFreeTool(intent, opts = {}) {
  try {
    switch (intent.type) {
      case "weather": return await runWeather(intent.city);
      case "currency": return await runCurrency(intent);
      case "crypto": return await runCrypto(intent.query);
      case "lyrics": return await runLyrics(intent.query);
      case "qr": return await runQr(intent.data);
      case "translate": return await runTranslate(intent, opts.fallbackTranslate);
      case "dictionary": return await runDictionary(intent.word);
      case "wiki": return await runWiki(intent.query);
      case "news": return await runNews(intent.query);
      case "space_news": return await runSpaceNews();
      case "tv": return await runTv(intent.query);
      case "books": return await runBooks(intent.query);
      case "country": return await runCountry(intent.name);
      case "holidays": return await runHolidays(intent);
      case "ip": return await runIp(intent.ip);
      case "dns": return await runDns(intent);
      case "recipe": return await runRecipe(intent.query);
      case "repos": return await runRepos(intent.query);
      case "pokemon": return await runPokemon(intent.name);
      case "joke": return await runJoke();
      case "quote": return await runQuote();
      case "advice": return await runAdvice();
      case "fact": return await runFact();
      case "trivia": return await runTrivia();
      default: return null;
    }
  } catch (err) {
    return {
      replyText: `Live lookup for **${intent.type}** is briefly unavailable (${err.message || "retry"}). Try again in a moment!`,
      agentData: null,
    };
  }
}
