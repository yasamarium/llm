// cadence/js/ui-chat.js — High-Performance Grouped Message Renderer, Voice Player, Polls, Swipe-to-Reply & Hover Actions
import {
  state, ICONS, esc, avatarHtml, formatTime, formatDateSep, formatBytes, formatDur,
  isVerifiedEntity, verifiedBadgeHtml, copyTextSafe, toast, compareMessages,
} from "./state.js";

const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];
const activeAudio = { el: null, btn: null, bars: [], speed: 1 };
const activeTrack = { el: null, btn: null, fill: null };
let lastRenderedChatId = null;
const settledMsgIds = new Set();

function safeUrl(raw) {
  const s = String(raw || "").trim();
  return /^(https?:\/\/|\/api\/msg\?)/i.test(s) ? s : "";
}

export function buildAgentCardHtml(data) {
  if (!data || typeof data !== "object") return "";
  if (data.kind === "site_deploy") {
    const liveUrl = safeUrl(data.url);
    const displayUrl = liveUrl.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    const badgeText = data.keyCheckOnly
      ? "KEY VERIFIED"
      : data.isUpdate
        ? `UPDATED · v${Number(data.version || 2)}`
        : "LIVE STATIC SITE";
    const badgeCls = data.isUpdate ? "is-update" : "";
    const keyBlock = data.editKey
      ? `<div class="site-key-box">
          <div class="site-key-top">
            <span class="site-key-label">EDIT KEY</span>
            <button type="button" class="agent-mini-btn" data-copy-val="${esc(data.editKey)}" data-copy-lbl="Edit key copied">${ICONS.copy}<span>Copy</span></button>
          </div>
          <code class="site-key-val">${esc(data.editKey)}</code>
          <div class="site-key-hint">Send this key + changes to edit anytime</div>
        </div>`
      : data.isUpdate
        ? `<div class="site-key-hint" style="margin-top:2px;">Same edit key stays active for future edits.</div>`
        : "";
    return `<div class="agent-card site-card">
      <div class="site-head">
        <span class="site-badge ${badgeCls}">${esc(badgeText)}</span>
        ${Array.isArray(data.files) && data.files.length ? `<span class="site-files-cnt">${data.files.length} ${data.files.length === 1 ? "file" : "files"}</span>` : ""}
      </div>
      <div class="site-title">${esc(data.title || data.slug || "Static Site")}</div>
      <div class="site-url-row">
        <span class="site-url-text truncate">${esc(displayUrl)}</span>
        <button type="button" class="agent-mini-btn" data-copy-val="${esc(liveUrl)}" data-copy-lbl="Link copied" title="Copy URL">${ICONS.copy}</button>
        <a class="agent-open-btn" href="${esc(liveUrl)}" target="_blank" rel="noopener noreferrer">Open</a>
      </div>
      ${keyBlock}
    </div>`;
  }

  if (data.kind === "tempmail" && data.address && data.inboxToken) {
    return `<div class="agent-card tm-card">
      <div class="site-head">
        <span class="tm-badge">TEMP MAIL</span>
        <span class="site-files-cnt truncate">${esc(data.domain || "disposable")}</span>
      </div>
      <div class="tm-addr-row">
        <code class="tm-addr-text truncate">${esc(data.address)}</code>
        <button type="button" class="agent-mini-btn" data-copy-val="${esc(data.address)}" data-copy-lbl="Email copied" title="Copy email">${ICONS.copy}</button>
        <button type="button" class="agent-open-btn tm-inbox-btn" data-open-inbox-token="${esc(data.inboxToken)}" data-open-inbox-addr="${esc(data.address)}">${ICONS.mail}<span>Inbox</span></button>
      </div>
      <div class="site-key-hint">Tap Inbox to view incoming emails &amp; OTP codes live</div>
    </div>`;
  }

  if (data.kind === "site_error") {
    return `<div class="agent-card site-err-card">${esc(data.message || "Could not verify edit key.")}</div>`;
  }

  if (data.kind === "media_audio" && Array.isArray(data.tracks) && data.tracks.length) {
    const rows = data.tracks.slice(0, 5).map((t, idx) => {
      const streamUrl = safeUrl(t.streamUrl);
      const artUrl = safeUrl(t.artwork);
      const dlUrl = safeUrl(t.downloadUrl || t.streamUrl);
      const watchUrl = safeUrl(t.watchUrl || "");
      const art = artUrl
        ? `<img src="${esc(artUrl)}" alt="" loading="lazy">`
        : `<span class="track-art-fb">♪</span>`;
      const metaParts = [t.artist || "Artist", t.duration || ""].filter(Boolean).join(" · ");
      const tagLabel = t.tag || (t.isPreview ? "30s" : "M4A");
      const ext = t.isPreview ? ".m4a" : ".m4a";
      return `<div class="track-row${t.isTop || idx === 0 ? " is-top" : ""}" data-track-id="${esc(t.id)}">
        <div class="track-art">${art}</div>
        <div class="track-meta">
          <div class="track-title truncate">${esc(t.title || "Untitled")}</div>
          <div class="track-sub"><span class="track-sub-txt truncate">${esc(metaParts)}</span><span class="track-tag">${esc(tagLabel)}</span>${watchUrl ? `<a class="yt-mini-link" href="${esc(watchUrl)}" target="_blank" rel="noopener noreferrer">YT</a>` : ""}</div>
          <div class="track-prog"><div class="track-prog-fill"></div></div>
        </div>
        <div class="track-actions">
          ${streamUrl ? `<button type="button" class="track-play-btn" data-track-play="${esc(streamUrl)}" aria-label="Play">${ICONS.play}</button>` : ""}
          ${dlUrl ? `<a class="track-dl-btn" href="${esc(dlUrl)}" target="_blank" rel="noopener noreferrer" download="${esc((t.title || "track").replace(/[^\w\s-]/g, "").trim() + ext)}" title="Download">${ICONS.download}</a>` : ""}
        </div>
      </div>`;
    }).join("");
    return `<div class="agent-card media-card"><div class="media-list">${rows}</div></div>`;
  }

  if (data.kind === "media_video" && Array.isArray(data.videos) && data.videos.length) {
    const rows = data.videos.slice(0, 5).map((v) => {
      const watchUrl = safeUrl(v.url);
      const thumb = safeUrl(v.thumbnail);
      const dlUrl = safeUrl(v.downloadUrl || "");
      const meta = [v.channel, v.views].filter(Boolean).join(" · ");
      return `<div class="yt-row">
        <a class="yt-thumb-wrap" href="${esc(watchUrl)}" target="_blank" rel="noopener noreferrer">
          ${thumb ? `<img class="yt-thumb" src="${esc(thumb)}" alt="" loading="lazy">` : `<div class="yt-thumb"></div>`}
          ${v.duration ? `<span class="yt-dur">${esc(v.duration)}</span>` : ""}
        </a>
        <div class="yt-meta">
          <a class="yt-title" href="${esc(watchUrl)}" target="_blank" rel="noopener noreferrer">${esc(v.title || "Video")}</a>
          <div class="yt-sub truncate">${esc(meta || "YouTube")}</div>
        </div>
        ${dlUrl ? `<a class="track-dl-btn" href="${esc(dlUrl)}" target="_blank" rel="noopener noreferrer" title="Audio link">${ICONS.download}</a>` : ""}
      </div>`;
    }).join("");
    return `<div class="agent-card media-card"><div class="media-list">${rows}</div></div>`;
  }

  // --- Free Public API Cards ---
  if (data.kind === "weather_card") {
    const days = (data.forecast || []).map((f) => `<div class="wx-day"><span>${esc(f.date)}</span><strong>${esc(f.maxC)}</strong><span class="wx-min">${esc(f.minC)}</span></div>`).join("");
    return `<div class="agent-card wx-card">
      <div class="site-head"><span class="tool-badge">WEATHER</span><span class="site-files-cnt truncate">${esc(data.place)}</span></div>
      <div class="wx-main">
        <div class="wx-temp">${esc(data.tempC)}°<span>C</span></div>
        <div class="wx-cond"><strong>${esc(data.desc)}</strong><span>Feels ${esc(data.feelsC)}°C · ${esc(data.tempF)}°F</span></div>
      </div>
      <div class="kv-grid">
        <div class="kv-tile"><span>Humidity</span><strong>${esc(data.humidity)}</strong></div>
        <div class="kv-tile"><span>Wind</span><strong>${esc(data.windKph)}</strong></div>
        <div class="kv-tile"><span>UV</span><strong>${esc(data.uv)}</strong></div>
      </div>
      ${days ? `<div class="wx-forecast">${days}</div>` : ""}
    </div>`;
  }

  if (data.kind === "currency_card") {
    return `<div class="agent-card">
      <div class="site-head"><span class="tool-badge">FX RATE</span><span class="site-files-cnt truncate">${esc(data.updated || "live")}</span></div>
      <div class="fx-eq">${esc(Number(data.amount).toLocaleString("en-US"))} ${esc(data.from)}</div>
      <div class="fx-res">= ${esc(Number(data.result).toLocaleString("en-US", { maximumFractionDigits: 2 }))} <span>${esc(data.to)}</span></div>
      <div class="site-key-hint">1 ${esc(data.from)} = ${esc(Number(data.rate).toFixed(4))} ${esc(data.to)}</div>
    </div>`;
  }

  if (data.kind === "crypto_card" && Array.isArray(data.items)) {
    const rows = data.items.map((c) => {
      const up = Number(c.change24h || 0) >= 0;
      const pct = `${up ? "+" : ""}${Number(c.change24h || 0).toFixed(2)}%`;
      return `<div class="crypto-row">
        <div class="crypto-left"><strong>${esc(c.name)}</strong><span>${esc(c.inr || "")}</span></div>
        <div class="crypto-right"><strong>${esc(c.usd)}</strong><span class="delta-pill ${up ? "up" : "dn"}">${esc(pct)}</span></div>
      </div>`;
    }).join("");
    return `<div class="agent-card"><div class="site-head"><span class="tool-badge">CRYPTO LIVE</span><span class="site-files-cnt">USD / INR</span></div><div class="media-list">${rows}</div></div>`;
  }

  if (data.kind === "lyrics_card") {
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">LYRICS</span>
        <button type="button" class="agent-mini-btn" data-copy-val="${esc(data.lyrics)}" data-copy-lbl="Lyrics copied">${ICONS.copy}<span>Copy</span></button>
      </div>
      <div class="site-title">${esc(data.title)}</div>
      <div class="site-key-hint">${esc([data.artist, data.album, data.duration].filter(Boolean).join(" · "))}</div>
      <pre class="lyrics-box">${esc(data.lyrics)}</pre>
    </div>`;
  }

  if (data.kind === "qr_card" && safeUrl(data.imgUrl)) {
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">QR CODE</span>
        <div style="display:flex;gap:5px;">
          <button type="button" class="agent-mini-btn" data-copy-val="${esc(data.data)}" data-copy-lbl="Copied">${ICONS.copy}</button>
          <a class="agent-open-btn" href="${esc(safeUrl(data.imgUrl))}" target="_blank" rel="noopener noreferrer" download="qr.png">PNG</a>
        </div>
      </div>
      <div class="qr-stage"><img src="${esc(safeUrl(data.imgUrl))}" alt="QR Code" loading="lazy"></div>
      <div class="site-key-hint truncate">${esc(data.data)}</div>
    </div>`;
  }

  if (data.kind === "translate_card") {
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">${esc(data.from)} → ${esc(data.to)}</span>
        <button type="button" class="agent-mini-btn" data-copy-val="${esc(data.translated)}" data-copy-lbl="Translation copied">${ICONS.copy}<span>Copy</span></button>
      </div>
      <div class="tr-src">${esc(data.source)}</div>
      <div class="tr-out">${esc(data.translated)}</div>
    </div>`;
  }

  if (data.kind === "dict_card") {
    const audio = safeUrl(data.audioUrl);
    const defs = (data.meanings || []).map((m) => `<div class="dict-m">
      <span class="dict-pos">${esc(m.pos)}</span>
      <div class="dict-def">${esc(m.def)}</div>
      ${m.example ? `<div class="dict-ex">“${esc(m.example)}”</div>` : ""}
      ${m.synonyms?.length ? `<div class="chip-row">${m.synonyms.map((s) => `<span class="mini-chip">${esc(s)}</span>`).join("")}</div>` : ""}
    </div>`).join("");
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">DICTIONARY</span>
        ${audio ? `<button type="button" class="agent-mini-btn" data-track-play="${esc(audio)}" title="Pronounce">${ICONS.play}<span>Listen</span></button>` : ""}
      </div>
      <div class="dict-word">${esc(data.word)} ${data.phonetic ? `<span>${esc(data.phonetic)}</span>` : ""}</div>
      <div class="media-list">${defs}</div>
    </div>`;
  }

  if (data.kind === "wiki_card") {
    const thumb = safeUrl(data.thumbnail);
    const link = safeUrl(data.url);
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">WIKIPEDIA</span>
        ${link ? `<a class="agent-open-btn" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Read</a>` : ""}
      </div>
      <div class="wiki-top">
        ${thumb ? `<img class="wiki-thumb" src="${esc(thumb)}" alt="" loading="lazy">` : ""}
        <div style="min-width:0;flex:1;">
          <div class="site-title">${esc(data.title)}</div>
          ${data.description ? `<div class="site-key-hint">${esc(data.description)}</div>` : ""}
        </div>
      </div>
      <div class="wiki-ext">${esc(data.extract)}</div>
    </div>`;
  }

  if (data.kind === "country_card") {
    const flag = safeUrl(data.flag);
    return `<div class="agent-card">
      <div class="site-head"><span class="tool-badge">COUNTRY</span><span class="site-files-cnt truncate">${esc(data.region)}</span></div>
      <div class="wiki-top">
        ${flag ? `<img class="country-flag" src="${esc(flag)}" alt="" loading="lazy">` : ""}
        <div style="min-width:0;flex:1;">
          <div class="site-title">${esc(data.name)}</div>
          <div class="site-key-hint truncate">${esc(data.official)}</div>
        </div>
      </div>
      <div class="kv-grid two">
        <div class="kv-tile"><span>Capital</span><strong>${esc(data.capital)}</strong></div>
        <div class="kv-tile"><span>${String(data.population || "").length === 2 ? "ISO" : "Population"}</span><strong>${esc(data.population)}</strong></div>
        <div class="kv-tile"><span>Currency</span><strong>${esc(data.currencies)}</strong></div>
        <div class="kv-tile"><span>Dial</span><strong>${esc(data.dial)}</strong></div>
      </div>
      <div class="site-key-hint">${esc(data.languages)}</div>
    </div>`;
  }

  if (data.kind === "ip_card") {
    const flag = safeUrl(data.flag);
    return `<div class="agent-card">
      <div class="site-head"><span class="tool-badge">${esc(data.mode || "IP")} LOOKUP</span><span class="site-files-cnt">${esc(data.asn || "")}</span></div>
      <div class="wiki-top">
        ${flag ? `<img class="country-flag sm" src="${esc(flag)}" alt="" loading="lazy">` : ""}
        <div class="site-title" style="font-family:var(--mono);font-size:13.5px;">${esc(data.target)}</div>
      </div>
      <div class="kv-grid two">
        <div class="kv-tile"><span>Location</span><strong>${esc(data.location)}</strong></div>
        <div class="kv-tile"><span>Timezone</span><strong>${esc(data.timezone)}</strong></div>
      </div>
      <div class="site-key-hint">ISP: ${esc(data.isp)}</div>
    </div>`;
  }

  if (data.kind === "recipe_card") {
    const img = safeUrl(data.image);
    const yt = safeUrl(data.youtube);
    return `<div class="agent-card">
      <div class="site-head">
        <span class="tool-badge">RECIPE</span>
        ${yt ? `<a class="yt-mini-link" href="${esc(yt)}" target="_blank" rel="noopener noreferrer">YouTube</a>` : `<span class="site-files-cnt truncate">${esc(data.meta)}</span>`}
      </div>
      ${img ? `<img class="recipe-img" src="${esc(img)}" alt="" loading="lazy">` : ""}
      <div class="site-title">${esc(data.title)}</div>
      <div class="site-key-hint">${esc(data.meta)}</div>
      <div class="chip-row">${(data.ingredients || []).map((i) => `<span class="mini-chip">${esc(i)}</span>`).join("")}</div>
      <div class="wiki-ext">${esc(data.instructions)}</div>
    </div>`;
  }

  if (data.kind === "pokemon_card") {
    const art = safeUrl(data.artwork);
    const bars = (data.stats || []).map((s) => `<div class="pk-stat"><span>${esc(s.name)}</span><div class="pk-bar"><i style="width:${Math.min(100, Math.round((s.val / 160) * 100))}%"></i></div><strong>${s.val}</strong></div>`).join("");
    return `<div class="agent-card">
      <div class="site-head"><span class="tool-badge">POKÉDEX #${esc(data.id)}</span><span class="site-files-cnt">${esc(data.height)} · ${esc(data.weight)}</span></div>
      <div class="wiki-top">
        ${art ? `<img class="poke-img" src="${esc(art)}" alt="" loading="lazy">` : ""}
        <div style="min-width:0;flex:1;">
          <div class="site-title">${esc(data.name)}</div>
          <div class="chip-row" style="margin-top:4px;">${(data.types || []).map((t) => `<span class="mini-chip accent">${esc(t)}</span>`).join("")}</div>
        </div>
      </div>
      <div class="pk-stats">${bars}</div>
    </div>`;
  }

  if (data.kind === "info_list" && Array.isArray(data.items) && data.items.length) {
    const rows = data.items.slice(0, 6).map((it) => {
      const link = safeUrl(it.url);
      const thumb = safeUrl(it.thumb);
      const inner = `${thumb ? `<img class="info-thumb" src="${esc(thumb)}" alt="" loading="lazy">` : ""}
        <div class="info-row-meta">
          <div class="info-row-title">${esc(it.title)}</div>
          ${it.sub ? `<div class="info-row-sub truncate">${esc(it.sub)}</div>` : ""}
        </div>
        ${it.badge ? `<span class="info-badge">${esc(it.badge)}</span>` : ""}`;
      return link
        ? `<a class="info-row" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
        : `<div class="info-row">${inner}</div>`;
    }).join("");
    return `<div class="agent-card media-card">
      <div class="site-head" style="padding:2px 4px 0;"><span class="tool-badge">${esc(data.heading || "RESULTS")}</span></div>
      <div class="media-list">${rows}</div>
    </div>`;
  }

  if (data.kind === "fun_card") {
    return `<div class="agent-card fun-card">
      <span class="tool-badge" style="align-self:flex-start;">${esc(data.tag || "NOTE")}</span>
      <div class="fun-title">${esc(data.title)}</div>
      ${data.body ? `<div class="fun-body">${esc(data.body)}</div>` : ""}
    </div>`;
  }

  if (data.kind === "trivia_card" && Array.isArray(data.options)) {
    const opts = data.options.map((o, i) => `<button type="button" class="trivia-opt" data-trivia-opt="${i}" data-trivia-ans="${Number(data.correctIndex)}">${esc(o)}</button>`).join("");
    return `<div class="agent-card trivia-card">
      <div class="site-head"><span class="tool-badge">TRIVIA · ${esc(String(data.difficulty || "").toUpperCase())}</span><span class="site-files-cnt truncate">${esc(data.category)}</span></div>
      <div class="trivia-q">${esc(data.question)}</div>
      <div class="media-list">${opts}</div>
    </div>`;
  }

  return "";
}

function stopActiveTrack() {
  if (activeTrack.el) {
    try { activeTrack.el.pause(); } catch {}
    if (activeTrack.btn) activeTrack.btn.innerHTML = ICONS.play;
    if (activeTrack.fill) activeTrack.fill.style.width = "0%";
    activeTrack.el = null;
    activeTrack.btn = null;
    activeTrack.fill = null;
  }
}

function stopActiveVoice() {
  if (activeAudio.el) {
    try { activeAudio.el.pause(); } catch {}
    if (activeAudio.btn) activeAudio.btn.innerHTML = ICONS.play;
    activeAudio.bars.forEach((b) => b.classList.remove("played"));
    activeAudio.el = null;
    activeAudio.btn = null;
    activeAudio.bars = [];
  }
}

function toggleTrackPlayback(row, btn, url) {
  stopActiveVoice();
  if (activeTrack.btn === btn && activeTrack.el) {
    if (activeTrack.el.paused) {
      activeTrack.el.play().catch(() => { btn.innerHTML = ICONS.play; toast("Audio unavailable"); });
      btn.innerHTML = ICONS.pause;
    } else {
      activeTrack.el.pause();
      btn.innerHTML = ICONS.play;
    }
    return;
  }
  stopActiveTrack();
  const fill = row?.querySelector(".track-prog-fill") || null;
  const el = new Audio(url);
  el.preload = "auto";
  activeTrack.el = el;
  activeTrack.btn = btn;
  activeTrack.fill = fill;
  btn.innerHTML = ICONS.pause;
  el.ontimeupdate = () => {
    if (!fill || !Number.isFinite(el.duration) || el.duration <= 0) return;
    fill.style.width = `${Math.min(100, (el.currentTime / el.duration) * 100)}%`;
  };
  el.onended = () => {
    btn.innerHTML = ICONS.play;
    if (fill) fill.style.width = "0%";
  };
  el.onerror = () => {
    btn.innerHTML = ICONS.play;
    toast("Stream unavailable — try download");
  };
  el.play().catch(() => {
    btn.innerHTML = ICONS.play;
    toast("Tap again to play");
  });
}

export function renderRichText(raw, query = "") {
  let s = esc(raw || "");
  // Protect code blocks first so URLs inside code stay untouched
  const slots = [];
  const stash = (html) => { const k = `\u0000S${slots.length}\u0000`; slots.push(html); return k; };
  s = s.replace(/```([\s\S]*?)```/g, (_, code) => stash(`<pre>${code.trim()}</pre>`));
  s = s.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${code}</code>`));
  // Markdown links [label](https://...)
  s = s.replace(/\[([^\]\n]+)\]\((https?:\/\/(?:(?!&(?:lt|gt|quot);)[^\s)<>])+)\)/gi, (_, lbl, url) => {
    const clean = url.replace(/[.,;:!?*]+$/, "");
    return stash(`<a href="${clean}" target="_blank" rel="noopener noreferrer">${lbl}</a>`);
  });
  // Bold & italic
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|\s)\*([^*\n]+)\*/g, "$1<em>$2</em>");
  // Auto-link bare URLs cleanly without swallowing trailing punctuation, markdown chars, or escaped &gt;/&lt;!
  s = s.replace(/(https?:\/\/(?:(?!&(?:lt|gt|quot|#39);)[^\s<>"'])+)/gi, (rawUrl) => {
    let clean = rawUrl;
    let trail = "";
    while (/[.,;:!?*\])]$/.test(clean)) {
      if (clean.endsWith(")") && (clean.match(/\(/g) || []).length >= (clean.match(/\)/g) || []).length) break;
      trail = clean.slice(-1) + trail;
      clean = clean.slice(0, -1);
    }
    return stash(`<a href="${clean}" target="_blank" rel="noopener noreferrer">${clean}</a>`) + trail;
  });
  // @mentions
  s = s.replace(/(^|\s)(@[a-zA-Z0-9._-]{2,28})/g, `$1<span class="msg-mention">$2</span>`);
  // Restore stashed code/links
  s = s.replace(/\u0000S(\d+)\u0000/g, (_, i) => slots[Number(i)] || "");
  // Search highlight
  if (query && query.trim().length > 0) {
    const qEsc = query.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    s = s.replace(new RegExp(`(${qEsc})(?![^<]*>)`, "gi"), `<mark class="hl">$1</mark>`);
  }
  return s;
}

function ticksHtml(msg) {
  if (msg._pending) return ICONS.clock;
  if (msg.status === "read" || (Array.isArray(msg.readBy) && msg.readBy.length > 1)) {
    return `<span class="tick-read">${ICONS.checks}</span>`;
  }
  if (msg.status === "delivered") return ICONS.checks;
  return ICONS.check;
}

function buildVoiceHtml(msg) {
  const wf = Array.isArray(msg.mediaMeta?.waveform) && msg.mediaMeta.waveform.length
    ? msg.mediaMeta.waveform
    : Array.from({ length: 28 }, (_, i) => 0.25 + ((Math.sin(i * 1.1 + (msg.timestamp || 0) % 7) + 1) * 0.34));
  const bars = wf.map((v, i) => `<span class="voice-bar" data-idx="${i}" style="height:${Math.max(4, Math.round(v * 24))}px"></span>`).join("");
  return `<div class="voice-player" data-audio-url="${esc(msg.mediaUrl)}">
    <button type="button" class="voice-play-btn" aria-label="Play">${ICONS.play}</button>
    <div class="voice-bars">${bars}</div>
    <div class="voice-meta">
      <span class="voice-dur">${formatDur(msg.duration || msg.mediaMeta?.duration || 0)}</span>
      <button type="button" class="voice-spd">1x</button>
    </div>
  </div>`;
}

function buildPollHtml(msg, myUser) {
  const p = msg.poll;
  if (!p) return "";
  const total = p.options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
  const opts = p.options.map((o, idx) => {
    const votes = o.votes || [];
    const voted = votes.includes(myUser);
    const pct = total > 0 ? Math.round((votes.length / total) * 100) : 0;
    return `<button type="button" class="poll-opt${voted ? " voted" : ""}" data-poll-msg="${esc(msg.id)}" data-poll-opt="${idx}">
      <span class="poll-fill" style="width:${pct}%"></span>
      <span class="poll-opt-label">${esc(o.text)}</span>
      <span class="poll-opt-pct">${total > 0 ? `${pct}%` : ""}</span>
    </button>`;
  }).join("");
  return `<div class="poll-card">
    <div class="poll-q">${esc(p.question)}</div>
    ${opts}
    <div class="poll-foot">${total} ${total === 1 ? "vote" : "votes"}${p.multi ? " · Multi" : ""}</div>
  </div>`;
}

function buildMediaHtml(msg, myUser) {
  if (msg.poll) return buildPollHtml(msg, myUser);
  if (!msg.mediaUrl) return "";
  const t = msg.mediaType;
  if (t === "image") {
    return `<img class="msg-img" src="${esc(msg.mediaUrl)}" alt="" loading="lazy" data-lb-url="${esc(msg.mediaUrl)}" data-lb-type="image" data-lb-name="${esc(msg.mediaMeta?.name || "image")}">`;
  }
  if (t === "video") {
    return `<video class="msg-video" src="${esc(msg.mediaUrl)}" controls playsinline preload="metadata"></video>`;
  }
  if (t === "audio") return buildVoiceHtml(msg);

  const nm = msg.mediaMeta?.name || msg.text || "Document";
  const ext = (nm.split(".").pop() || "FILE").slice(0, 4);
  const sz = msg.mediaMeta?.size ? formatBytes(msg.mediaMeta.size) : "";
  return `<a class="msg-file-card" href="${esc(msg.mediaUrl)}" target="_blank" rel="noopener" download="${esc(nm)}">
    <div class="msg-file-icon">${esc(ext)}</div>
    <div class="msg-file-meta">
      <div class="msg-file-name">${esc(nm)}</div>
      <div class="msg-file-size">${esc(sz)}</div>
    </div>
    ${ICONS.download}
  </a>`;
}

function fmtMs(ms) {
  const v = Math.max(0, Number(ms || 0));
  return v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${Math.round(v)}ms`;
}

export function buildAgentRunHtml(msg) {
  const plan = msg._plan || { stage: "THINKING", steps: ["Analyzing prompt", "Calling ASCloud", "Verifying output"], tickers: ["intent.route()", "ascloud.exec()", "ui.render()"] };
  const activeIdx = Math.min(plan.steps.length - 1, Number(msg._activeStep || 0));
  const doneAll = Boolean(msg._planDone);
  const elapsed = fmtMs(msg._elapsedMs || 0);
  const ticker = plan.tickers?.[Math.min(plan.tickers.length - 1, Number(msg._tickerIdx || 0))] || "agent.run()";
  const rows = plan.steps.map((lbl, idx) => {
    const st = doneAll || idx < activeIdx ? "done" : idx === activeIdx ? "active" : "pending";
    const stepTime = msg._realSteps?.[idx]?.ms ? fmtMs(msg._realSteps[idx].ms) : "";
    const detail = msg._realSteps?.[idx]?.detail ? ` · ${esc(msg._realSteps[idx].detail)}` : "";
    return `<div class="ar-step ${st}" data-ar-step="${idx}">
      <span class="ar-node">${st === "done" ? "✓" : st === "active" ? `<i class="ar-spin-dot"></i>` : ""}</span>
      <span class="ar-lbl">${esc(lbl)}${detail}</span>
      <span class="ar-step-ms">${st === "done" ? stepTime : st === "active" ? "live" : ""}</span>
    </div>`;
  }).join("");
  return `<div class="agent-run-card${doneAll ? " done" : ""}" data-run-id="${esc(msg.id)}">
    <div class="ar-beam"></div>
    <div class="ar-head">
      <div class="ar-head-l">
        <span class="ar-orb${doneAll ? " ok" : ""}"><i></i></span>
        <span class="ar-stage-pill">${esc(doneAll ? "DONE" : plan.stage)}</span>
      </div>
      <span class="ar-timer" data-ar-timer>${esc(elapsed)}</span>
    </div>
    <div class="ar-steps">${rows}</div>
    <div class="ar-ticker"><span class="ar-prompt">&gt;</span><span class="ar-cmd" data-ar-cmd>${esc(doneAll ? "complete · mounting response" : ticker)}</span><span class="ar-cur"></span></div>
  </div>`;
}

export function buildAgentTraceHtml(trace) {
  if (!trace || !Array.isArray(trace.steps) || !trace.steps.length) return "";
  const count = trace.steps.length;
  const dur = fmtMs(trace.totalMs || 0);
  const rows = trace.steps.map((s) => `<div class="at-row">
    <span class="at-ok">✓</span>
    <span class="at-lbl">${esc(s.label)}${s.detail ? ` <em class="at-det">${esc(s.detail)}</em>` : ""}</span>
    <span class="at-ms">${esc(fmtMs(s.ms || 0))}</span>
  </div>`).join("");
  return `<div class="agent-trace-wrap">
    <button type="button" class="agent-trace-pill" data-trace-toggle="1">
      <span class="at-dot"></span>
      <span>${esc(trace.stage || "AGENT")} · ${count} steps · ${esc(dur)}</span>
      <span class="at-chev">▾</span>
    </button>
    <div class="agent-trace-drawer">${rows}</div>
  </div>`;
}

export function renderMessages(container, msgs, handlers) {
  const myUser = (state.user?.username || "").toLowerCase();
  const curChatId = state.activeChatId || "";
  if (curChatId !== lastRenderedChatId) {
    settledMsgIds.clear();
    lastRenderedChatId = curChatId;
  }
  const isGroup = state.activeChat && state.activeChat.type !== "direct" && state.activeChat.type !== "saved" && state.activeChat.type !== "ai";
  const q = state.chatSearchQuery || "";
  const seenIds = new Set();
  const visible = msgs
    .filter((m) => {
      if (!m || !m.id || seenIds.has(m.id)) return false;
      if (Array.isArray(m.deletedFor) && m.deletedFor.includes(myUser)) return false;
      seenIds.add(m.id);
      return true;
    })
    .slice()
    .sort(compareMessages);

  if (!visible.length) {
    if (state.activeChat?.type === "ai") {
      container.innerHTML = `<div class="tunsa-empty">
        <div class="tunsa-empty-icon"><img src="/icons/tunsa-ai.svg" alt="TUNSA AI"></div>
        <div style="display:flex;align-items:center;gap:6px;font-size:18px;font-weight:700;">TUNSA AI ${verifiedBadgeHtml(16)}</div>
        <span class="ai-tag-pill">ASCloud</span>
        <div class="ai-starters">
          ${["Weather in Delhi", "BTC & ETH price", "Play Mockingbird", "Mockingbird lyrics", "Give me a tempmail", "Build a portfolio site"].map((p) =>
            `<button type="button" class="ai-starter-chip" data-starter="${esc(p)}">${esc(p)}</button>`
          ).join("")}
        </div>
      </div>`;
      container.querySelectorAll("[data-starter]").forEach((b) => {
        b.onclick = () => handlers.onStarter?.(b.dataset.starter);
      });
      return;
    }
    container.innerHTML = `<div class="side-empty" style="margin:auto;"><span>No messages yet</span></div>`;
    return;
  }

  let html = "";
  let prevDay = "";
  for (let i = 0; i < visible.length; i++) {
    const m = visible[i];
    const prev = visible[i - 1];
    const next = visible[i + 1];
    const dayStr = formatDateSep(m.timestamp || Date.now());
    if (dayStr !== prevDay) {
      html += `<div class="date-sep">${esc(dayStr)}</div>`;
      prevDay = dayStr;
    }

    const sender = (m.sender || "").toLowerCase();
    const isOut = sender === myUser;
    const samePrev = prev && (prev.sender || "").toLowerCase() === sender && (m.timestamp - prev.timestamp) < 300000 && formatDateSep(prev.timestamp) === dayStr;
    const sameNext = next && (next.sender || "").toLowerCase() === sender && (next.timestamp - m.timestamp) < 300000 && formatDateSep(next.timestamp) === dayStr;

    const isSettled = settledMsgIds.has(m.id);
    const cls = [
      "msg-row",
      isOut ? "out" : "in",
      samePrev ? "" : "first-in-group",
      sameNext ? "" : "last-in-group",
      isSettled ? "settled" : "",
    ].filter(Boolean).join(" ");
    settledMsgIds.add(m.id);

    const showAv = !isOut && !sameNext;
    const avSlot = isOut ? "" : `<div class="msg-av-slot">${showAv ? avatarHtml({ username: m.sender, displayName: m.senderName, pfp: m.senderPfp }, 28) : ""}</div>`;

    const mediaOnly = Boolean(m.mediaUrl && (m.mediaType === "image" || m.mediaType === "video") && !m.text);
    const delCls = m.deletedForAll ? " deleted" : "";
    const isAiMsg = sender === "tunsa" || Boolean(m.isAi);
    const showSenderHeader = isAiMsg || (isGroup && !isOut && !samePrev);
    const senderBadge = isAiMsg
      ? `${verifiedBadgeHtml(13)}<span class="ai-tag-pill">ASCloud</span>`
      : (isVerifiedEntity({ username: m.sender, verified: m.senderVerified }) ? verifiedBadgeHtml(13) : "");
    const traceHtml = isAiMsg && !m._thinking && m.agentTrace ? buildAgentTraceHtml(m.agentTrace) : "";
    const textInner = m._thinking
      ? buildAgentRunHtml(m)
      : `${traceHtml}${(m.text || m._streaming) && !m.poll ? `<span class="msg-text" data-stream-id="${esc(m.id)}">${renderRichText(m.text || "", q)}${m._streaming ? `<span class="tunsa-caret"></span>` : ""}</span>` : ""}`;
    const agentSlotHtml = isAiMsg && !m._thinking
      ? `<div class="agent-slot" data-agent-id="${esc(m.id)}">${m._streaming ? "" : buildAgentCardHtml(m.agentData)}</div>`
      : "";

    const bodyHtml = m.deletedForAll
      ? `<span>Message deleted</span>`
      : `
        ${showSenderHeader && !samePrev ? `<div class="msg-sender" data-open-user="${esc(m.sender)}">${esc(isAiMsg ? "TUNSA AI" : (m.senderName || m.sender))}${senderBadge}</div>` : ""}
        ${m.forwardedFrom ? `<div class="msg-fwd">${ICONS.forward}<span>${esc(m.forwardedFrom)}</span></div>` : ""}
        ${m.replyTo?.id ? `<div class="msg-reply-box" data-jump="${esc(m.replyTo.id)}">
          <div class="msg-reply-author">${esc(m.replyTo.senderName || m.replyTo.sender)}</div>
          <div class="msg-reply-text">${esc(m.replyTo.text || (m.replyTo.mediaType ? `[${m.replyTo.mediaType}]` : ""))}</div>
        </div>` : ""}
        ${buildMediaHtml(m, myUser)}
        ${textInner}
        ${agentSlotHtml}
      `;

    const reactions = m.reactions && typeof m.reactions === "object"
      ? Object.entries(m.reactions).filter(([, list]) => Array.isArray(list) && list.length > 0)
      : [];
    const rxHtml = reactions.length
      ? `<div class="reactions-row">${reactions.map(([em, list]) => {
          const mine = list.includes(myUser);
          return `<button type="button" class="rx-pill${mine ? " mine" : ""}" data-react-msg="${esc(m.id)}" data-react-emoji="${esc(em)}">${em}<span class="rx-cnt">${list.length}</span></button>`;
        }).join("")}</div>`
      : "";

    const metaHtml = m._thinking ? "" : `<span class="msg-meta" data-meta-id="${esc(m.id)}">${m.pinned ? "📌" : ""}${m.editedAt ? "edited " : ""}${formatTime(m.timestamp)}${isOut ? ` ${ticksHtml(m)}` : ""}</span>`;
    const hoverBar = (m.deletedForAll || m._thinking || m._streaming) ? "" : `<div class="msg-hover-bar">
      ${QUICK_REACTIONS.slice(0, 3).map((e) => `<button type="button" class="mh-btn" data-react-msg="${esc(m.id)}" data-react-emoji="${e}">${e}</button>`).join("")}
      <button type="button" class="mh-btn" data-act="reply" data-mid="${esc(m.id)}" title="Reply">${ICONS.reply}</button>
      <button type="button" class="mh-btn" data-act="more" data-mid="${esc(m.id)}" title="More">${ICONS.more}</button>
    </div>`;

    html += `<div class="${cls}" data-mid="${esc(m.id)}">
      <div class="swipe-icon">${ICONS.reply}</div>
      ${avSlot}
      <div style="display:flex;flex-direction:column;min-width:0;max-width:100%;align-items:${isOut ? "flex-end" : "flex-start"};">
        <div class="msg-bubble${mediaOnly ? " media-only" : ""}${isAiMsg ? " ai-bubble" : ""}${delCls}">${bodyHtml}${metaHtml}</div>
        ${rxHtml}
      </div>
      ${hoverBar}
    </div>`;
  }

  container.innerHTML = html;
  // Gracefully swap broken external cover-art / card thumbnails
  container.querySelectorAll(".track-art img").forEach((img) => {
    img.addEventListener("error", () => {
      const fb = document.createElement("span");
      fb.className = "track-art-fb";
      fb.textContent = "♪";
      img.replaceWith(fb);
    }, { once: true });
  });
  container.querySelectorAll(".wiki-thumb, .country-flag, .info-thumb, .recipe-img, .poke-img").forEach((img) => {
    img.addEventListener("error", () => img.remove(), { once: true });
  });
  bindMessageEvents(container, visible, handlers);
}

function bindMessageEvents(container, msgs, handlers) {
  const byId = new Map(msgs.map((m) => [m.id, m]));

  // Click handlers (reactions, reply jump, hover bar, lightbox, polls, sender profile)
  container.onclick = (e) => {
    const traceToggle = e.target.closest("[data-trace-toggle]");
    if (traceToggle) {
      traceToggle.closest(".agent-trace-wrap")?.classList.toggle("open");
      return;
    }
    const trBtn = e.target.closest("[data-trivia-opt]");
    if (trBtn) {
      const card = trBtn.closest(".trivia-card");
      if (!card || card.dataset.answered === "1") return;
      card.dataset.answered = "1";
      const pick = Number(trBtn.dataset.triviaOpt);
      const ans = Number(trBtn.dataset.triviaAns);
      card.querySelectorAll("[data-trivia-opt]").forEach((b) => {
        const i = Number(b.dataset.triviaOpt);
        b.disabled = true;
        if (i === ans) b.classList.add("correct");
        else if (i === pick) b.classList.add("wrong");
      });
      toast(pick === ans ? "Correct!" : "Not quite — green marks the answer");
      return;
    }
    const inboxBtn = e.target.closest("[data-open-inbox-token]");
    if (inboxBtn) {
      handlers.onOpenTempMail?.(inboxBtn.dataset.openInboxAddr, inboxBtn.dataset.openInboxToken);
      return;
    }
    const copyBtn = e.target.closest("[data-copy-val]");
    if (copyBtn) {
      copyTextSafe(copyBtn.dataset.copyVal).then((ok) => toast(ok ? (copyBtn.dataset.copyLbl || "Copied") : "Copy failed"));
      return;
    }
    const trackPlay = e.target.closest("[data-track-play]");
    if (trackPlay) {
      toggleTrackPlayback(trackPlay.closest(".track-row"), trackPlay, trackPlay.dataset.trackPlay);
      return;
    }
    const reactBtn = e.target.closest("[data-react-msg]");
    if (reactBtn) {
      handlers.onReact(reactBtn.dataset.reactMsg, reactBtn.dataset.reactEmoji);
      return;
    }
    const actBtn = e.target.closest("[data-act]");
    if (actBtn) {
      const m = byId.get(actBtn.dataset.mid);
      if (!m) return;
      if (actBtn.dataset.act === "reply") handlers.onReply(m);
      else if (actBtn.dataset.act === "more") handlers.onMenu(m, actBtn.getBoundingClientRect());
      return;
    }
    const jump = e.target.closest("[data-jump]");
    if (jump) {
      handlers.onJump(jump.dataset.jump);
      return;
    }
    const lb = e.target.closest("[data-lb-url]");
    if (lb) {
      handlers.onLightbox(lb.dataset.lbUrl, lb.dataset.lbType, lb.dataset.lbName);
      return;
    }
    const pollOpt = e.target.closest("[data-poll-opt]");
    if (pollOpt) {
      handlers.onPollVote(pollOpt.dataset.pollMsg, Number(pollOpt.dataset.pollOpt));
      return;
    }
    const userEl = e.target.closest("[data-open-user]");
    if (userEl) {
      handlers.onOpenUser(userEl.dataset.openUser);
      return;
    }
    const spdBtn = e.target.closest(".voice-spd");
    if (spdBtn) {
      const next = activeAudio.speed === 1 ? 1.5 : activeAudio.speed === 1.5 ? 2 : 1;
      activeAudio.speed = next;
      if (activeAudio.el) activeAudio.el.playbackRate = next;
      container.querySelectorAll(".voice-spd").forEach((b) => { b.textContent = `${next}x`; });
      return;
    }
    const playBtn = e.target.closest(".voice-play-btn");
    if (playBtn) {
      const player = playBtn.closest(".voice-player");
      toggleVoicePlayback(player, playBtn);
      return;
    }
    const bar = e.target.closest(".voice-bars");
    if (bar && activeAudio.el && bar.closest(".voice-player") === activeAudio.btn?.closest(".voice-player")) {
      const rect = bar.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      if (Number.isFinite(activeAudio.el.duration)) activeAudio.el.currentTime = frac * activeAudio.el.duration;
    }
  };

  // Desktop right-click context menu
  container.oncontextmenu = (e) => {
    const row = e.target.closest(".msg-row[data-mid]");
    if (!row) return;
    const m = byId.get(row.dataset.mid);
    if (!m || m.deletedForAll) return;
    e.preventDefault();
    handlers.onMenu(m, { left: e.clientX, top: e.clientY, right: e.clientX, bottom: e.clientY });
  };

  // Mobile Touch Swipe-to-Reply & Long-Press Action Sheet
  let touchStartX = 0, touchStartY = 0, activeRow = null, longPressTimer = null, swiping = false;
  container.ontouchstart = (e) => {
    const row = e.target.closest(".msg-row[data-mid]");
    if (!row) return;
    const t = e.touches[0];
    touchStartX = t.clientX; touchStartY = t.clientY;
    activeRow = row; swiping = false;
    const m = byId.get(row.dataset.mid);
    if (m && !m.deletedForAll) {
      longPressTimer = setTimeout(() => {
        if (!swiping) {
          navigator.vibrate?.(12);
          handlers.onMenu(m, { left: t.clientX, top: t.clientY, right: t.clientX, bottom: t.clientY }, true);
        }
      }, 420);
    }
  };
  container.ontouchmove = (e) => {
    if (!activeRow) return;
    const t = e.touches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dy) > 14 && !swiping) { clearTimeout(longPressTimer); activeRow = null; return; }
    if (dx > 12 && Math.abs(dx) > Math.abs(dy)) {
      swiping = true;
      clearTimeout(longPressTimer);
      const shift = Math.min(68, dx * 0.72);
      activeRow.style.transform = `translateX(${shift}px)`;
      const icon = activeRow.querySelector(".swipe-icon");
      if (icon) { icon.style.opacity = String(Math.min(1, shift / 48)); icon.style.left = `${-shift + 10}px`; }
    }
  };
  const endTouch = () => {
    clearTimeout(longPressTimer);
    if (activeRow) {
      const m = byId.get(activeRow.dataset.mid);
      const match = /translateX\(([0-9.]+)px\)/.exec(activeRow.style.transform || "");
      const dist = match ? Number(match[1]) : 0;
      activeRow.style.transform = "";
      const icon = activeRow.querySelector(".swipe-icon");
      if (icon) icon.style.opacity = "0";
      if (dist > 46 && m && !m.deletedForAll) {
        navigator.vibrate?.(10);
        handlers.onReply(m);
      }
      activeRow = null;
    }
  };
  container.ontouchend = endTouch;
  container.ontouchcancel = endTouch;
}

function toggleVoicePlayback(player, btn) {
  const url = player.dataset.audioUrl;
  const bars = Array.from(player.querySelectorAll(".voice-bar"));
  if (activeAudio.btn === btn && activeAudio.el) {
    if (activeAudio.el.paused) {
      activeAudio.el.play().catch(() => {});
      btn.innerHTML = ICONS.pause;
    } else {
      activeAudio.el.pause();
      btn.innerHTML = ICONS.play;
    }
    return;
  }
  stopActiveTrack();
  stopActiveVoice();
  const el = new Audio(url);
  el.playbackRate = activeAudio.speed;
  activeAudio.el = el;
  activeAudio.btn = btn;
  activeAudio.bars = bars;
  btn.innerHTML = ICONS.pause;
  el.ontimeupdate = () => {
    if (!Number.isFinite(el.duration) || el.duration <= 0) return;
    const idx = Math.floor((el.currentTime / el.duration) * bars.length);
    bars.forEach((b, i) => b.classList.toggle("played", i <= idx));
  };
  el.onended = () => {
    btn.innerHTML = ICONS.play;
    bars.forEach((b) => b.classList.remove("played"));
  };
  el.play().catch(() => { btn.innerHTML = ICONS.play; });
}
