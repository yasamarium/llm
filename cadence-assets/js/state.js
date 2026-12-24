// cadence/js/state.js — Central Reactive Store, Helpers, Formatting & Crisp Vector Icon Set

export const ICONS = {
  chat: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.9-.95L3 21l1.45-5.3A8.4 8.4 0 0 1 4 12a8.5 8.5 0 1 1 17 0Z"/></svg>`,
  users: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  story: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9" stroke-dasharray="14 6"/><circle cx="12" cy="12" r="4"/></svg>`,
  bookmark: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>`,
  star: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  command: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z"/></svg>`,
  settings: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>`,
  compose: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  groupPlus: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg>`,
  search: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  panel: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><line x1="15" y1="3" x2="15" y2="21"/></svg>`,
  back: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  x: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
  chevUp: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
  chevDown: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
  attach: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>`,
  poll: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><line x1="6" y1="20" x2="6" y2="14"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="18" y1="20" x2="18" y2="10"/></svg>`,
  smile: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>`,
  mic: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="11" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`,
  send: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>`,
  reply: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>`,
  forward: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>`,
  edit: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  trash: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
  pin: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/></svg>`,
  mute: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`,
  copy: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
  download: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>`,
  upload: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
  user: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  checks: `<svg width="15" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>`,
  clock: `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>`,
  play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
  more: `<svg class="icon-sm" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>`,
  archive: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>`,
  link: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`,
  ban: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`,
  plus: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>`,
  mail: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>`,
  refresh: `<svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>`,
  sparkle: `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16z"/></svg>`,
};

export const VERIFIED_BADGE_PATH = "M 9.58 2.97 Q 12.00 0.50 14.42 2.97 Q 17.75 2.04 18.61 5.39 Q 21.96 6.25 21.03 9.58 Q 23.50 12.00 21.03 14.42 Q 21.96 17.75 18.61 18.61 Q 17.75 21.96 14.42 21.03 Q 12.00 23.50 9.58 21.03 Q 6.25 21.96 5.39 18.61 Q 2.04 17.75 2.97 14.42 Q 0.50 12.00 2.97 9.58 Q 2.04 6.25 5.39 5.39 Q 6.25 2.04 9.58 2.97 Z";

export function isOwnerEntity(entity) {
  if (!entity) return false;
  const h = String(entity.username || (entity.type === "direct" ? entity.handle : "") || "").toLowerCase();
  return h === "as" || entity.role === "owner";
}

export function isVerifiedEntity(entity) {
  if (!entity) return false;
  if (entity.type === "saved") return false;
  const gOwner = String(entity.owner || "").toLowerCase();
  return Boolean(entity.verified || isOwnerEntity(entity) || gOwner === "as");
}

export function verifiedBadgeHtml(size = 15, title = "Verified") {
  return `<span class="v-seal" title="${title}" aria-label="Verified" style="width:${size}px;height:${size}px;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;vertical-align:middle;">
    <svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true">
      <path d="${VERIFIED_BADGE_PATH}" fill="#1D9BF0"/>
      <path d="M8.0 12.6L10.7 15.3L16.2 9.4" stroke="#FFFFFF" stroke-width="2.55" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
  </span>`;
}

export function buildInviteUrl(code) {
  return `${window.location.origin}/cadence?join=${encodeURIComponent(String(code || "").trim())}`;
}

export function extractInviteCode(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  try {
    if (/^https?:\/\//i.test(s) || s.includes("?join=")) {
      const u = new URL(s.startsWith("http") ? s : `${window.location.origin}/${s.replace(/^\/+/, "")}`);
      const jc = u.searchParams.get("join");
      if (jc) return jc.trim();
    }
  } catch {}
  const m = s.match(/[?&]join=([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  return s.replace(/^\/+|\/+$/g, "");
}

export async function copyTextSafe(text) {
  const val = String(text || "");
  if (!val) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(val);
      return true;
    }
  } catch {}
  try {
    const ta = document.createElement("textarea");
    ta.value = val;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function hydrateIcons(root = document) {
  root.querySelectorAll("[data-icon]").forEach((el) => {
    const name = el.getAttribute("data-icon");
    if (ICONS[name] && !el.innerHTML.trim()) el.innerHTML = ICONS[name];
  });
}

const AV_GRADIENTS = [
  "linear-gradient(145deg,#c96446,#8f3e29)",
  "linear-gradient(145deg,#b5894b,#755528)",
  "linear-gradient(145deg,#4f8c6c,#2c5c43)",
  "linear-gradient(145deg,#4d749c,#2b4969)",
  "linear-gradient(145deg,#8d5e91,#5c3861)",
  "linear-gradient(145deg,#a35c5c,#693333)",
  "linear-gradient(145deg,#5d7874,#344a47)",
  "linear-gradient(145deg,#6f665d,#423c36)",
];

export function avatarGrad(seed = "c") {
  let h = 0;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AV_GRADIENTS[h % AV_GRADIENTS.length];
}

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function initials(name = "?") {
  const clean = String(name || "?").trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
}

export function avatarHtml(entity, size = 40, { dot = false, ring = null, badge = null } = {}) {
  const name = entity?.name || entity?.displayName || entity?.username || "?";
  const img = entity?.pfp || entity?.avatar || null;
  const mode = entity?.statusMode || (entity?.online ? "online" : "offline");
  const inner = img
    ? `<img src="${esc(img)}" alt="" loading="lazy">`
    : `<span>${esc(initials(name))}</span>`;
  const dotHtml = dot && mode !== "offline" ? `<span class="av-dot ${esc(mode)}"></span>` : "";
  const cls = ring ? `av av-ring ${ring === "seen" ? "seen" : ""}` : "av";
  return `<div class="${cls}" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.36)}px;">
    <div class="av-inner" style="${img ? "" : `background:${avatarGrad(entity?.username || entity?.id || name)}`}">${inner}</div>
    ${dotHtml}${badge || ""}
  </div>`;
}

export function formatBytes(n) {
  const b = Number(n || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1073741824) return `${(b / 1048576).toFixed(2)} MB`;
  return `${(b / 1073741824).toFixed(2)} GB`;
}

export function formatTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function formatChatListTime(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return formatTime(ts);
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  const diffDays = (now - d) / 86400000;
  if (diffDays < 7) return d.toLocaleDateString([], { weekday: "short" });
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatDateSep(ts) {
  const d = new Date(ts);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export function formatLastSeen(ts, online) {
  if (online) return "online";
  if (!ts) return "offline";
  const diff = Math.max(0, Date.now() - ts);
  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
}

export function dmId(a, b) {
  const s = [String(a || "").toLowerCase(), String(b || "").toLowerCase()].sort();
  return `dm_${s[0]}__${s[1]}`;
}

export function formatDur(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Local Appearance Settings (versioned v2 so default switches cleanly to bespoke ember palette!)
const SETTINGS_KEY = "cadence_ui_settings_v2";
export function loadUiSettings() {
  try {
    return {
      accent: "ember",
      density: "comfortable",
      wallpaper: "dots",
      sound: true,
      notifications: false,
      ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"),
    };
  } catch {
    return { accent: "ember", density: "comfortable", wallpaper: "dots", sound: true, notifications: false };
  }
}
export function saveUiSettings(s) {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch {}
}

// Reactive State Store
export const state = {
  user: null,
  token: null,
  navTab: "chats",     // chats | groups | status | saved | starred
  filter: "all",       // all | unread | groups | direct | archived
  searchQuery: "",
  conversations: [],
  groups: [],
  users: [],
  presence: {},        // username -> { online, statusMode, statusText, statusEmoji, lastSeen }
  statuses: [],
  prefs: { pinned: [], muted: [], archived: [], starred: [] },
  activeChatId: null,
  activeChat: null,
  messages: {},        // chatId -> [msg]
  typing: {},          // chatId -> Set<username>
  localReadAt: JSON.parse(localStorage.getItem("cadence_read_at_v1") || "{}"),
  drafts: JSON.parse(localStorage.getItem("cadence_drafts_v1") || "{}"),
  replyTo: null,
  editingMsg: null,
  infoOpen: false,
  infoTab: "media",    // media | files | links | pinned | members
  relayOnline: false,
  wsConnected: false,
  settings: loadUiSettings(),
  searchMatches: [],
  searchCursor: 0,
  chatSearchQuery: "",
  uploads: new Map(),  // uploadId -> { name, pct, label, phase }
  listeners: new Set(),
};

export function saveAuth(user, token) {
  state.user = user;
  state.token = token;
  if (user && token) {
    localStorage.setItem("as_user", JSON.stringify(user));
    localStorage.setItem("as_token", token);
    localStorage.setItem("as_msg_current_user", JSON.stringify(user));
    localStorage.setItem("as_msg_token", token);
  } else {
    localStorage.removeItem("as_user");
    localStorage.removeItem("as_token");
    localStorage.removeItem("as_msg_current_user");
    localStorage.removeItem("as_msg_token");
  }
}

export function loadSavedAuth() {
  try {
    const rawU = localStorage.getItem("as_user") || localStorage.getItem("as_msg_current_user");
    const tok = localStorage.getItem("as_token") || localStorage.getItem("as_msg_token");
    if (rawU && tok) return { user: JSON.parse(rawU), token: tok };
  } catch {}
  return { user: null, token: null };
}

export function saveDraft(chatId, text) {
  if (!chatId) return;
  if (text && text.trim()) state.drafts[chatId] = text;
  else delete state.drafts[chatId];
  try { localStorage.setItem("cadence_drafts_v1", JSON.stringify(state.drafts)); } catch {}
}

export function markChatReadLocal(chatId, ts = Date.now()) {
  if (!chatId) return;
  state.localReadAt[chatId] = Math.max(Number(state.localReadAt[chatId] || 0), ts);
  try { localStorage.setItem("cadence_read_at_v1", JSON.stringify(state.localReadAt)); } catch {}
}

// ---------------------------------------------------------------------------
// Cache-First Local Persistence (0ms instant UI -> background server merge!)
// ---------------------------------------------------------------------------
const CACHE_PREFIX = "cadence_c_v1:";
const MAX_CACHED_MSGS = 180;

export function cacheGet(key, fallback = null) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function cacheSet(key, val) {
  const fullKey = CACHE_PREFIX + key;
  try {
    localStorage.setItem(fullKey, JSON.stringify(val));
  } catch {
    // Quota guard: evict oldest message caches and retry once
    try {
      const msgKeys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX + "msgs:")) msgKeys.push(k);
      }
      for (const k of msgKeys.slice(0, Math.max(1, Math.floor(msgKeys.length / 2)))) {
        localStorage.removeItem(k);
      }
      localStorage.setItem(fullKey, JSON.stringify(val));
    } catch {}
  }
}

export function loadChatMsgsCache(chatId) {
  if (!chatId) return [];
  const arr = cacheGet(`msgs:${chatId}`, []);
  return Array.isArray(arr) ? arr : [];
}

export function saveChatMsgsCache(chatId, msgs) {
  if (!chatId || !Array.isArray(msgs)) return;
  const clean = msgs
    .filter((m) => m && m.id && !m._thinking)
    .slice(-MAX_CACHED_MSGS)
    .map((m) => {
      if (m._streaming) {
        const copy = { ...m };
        delete copy._streaming;
        return copy;
      }
      return m;
    });
  cacheSet(`msgs:${chatId}`, clean);
}

// Strict causal message comparator (guarantees user prompt ALWAYS stays above its TUNSA AI reply!)
export function compareMessages(a, b) {
  if (!a || !b) return 0;
  if (b.promptMsgId && b.promptMsgId === a.id) return -1;
  if (a.promptMsgId && a.promptMsgId === b.id) return 1;
  if (b.replyTo?.id && b.isAi && b.replyTo.id === a.id) return -1;
  if (a.replyTo?.id && a.isAi && a.replyTo.id === b.id) return 1;
  const dt = Number(a.timestamp || 0) - Number(b.timestamp || 0);
  if (dt !== 0) return dt;
  const aiDiff = (a.isAi ? 1 : 0) - (b.isAi ? 1 : 0);
  if (aiDiff !== 0) return aiDiff;
  return String(a.id || "").localeCompare(String(b.id || ""));
}

// Merge server + local messages cleanly so cold serverless containers NEVER wipe history!
export function mergeMessageLists(localList = [], serverList = []) {
  const byId = new Map();
  for (const m of localList) {
    if (m && m.id) byId.set(m.id, m);
  }
  for (const sm of serverList) {
    if (!sm || !sm.id) continue;
    const lm = byId.get(sm.id);
    if (!lm) {
      byId.set(sm.id, sm);
    } else if (lm._thinking || lm._streaming) {
      // Never clobber an active smooth reveal animation!
      continue;
    } else {
      byId.set(sm.id, {
        ...lm,
        ...sm,
        // Preserve locally deleted/edited/read state & earlier monotonic timestamp
        timestamp: Math.min(Number(lm.timestamp || sm.timestamp || 0), Number(sm.timestamp || lm.timestamp || 0)) || Number(sm.timestamp || lm.timestamp || 0),
        agentTrace: sm.agentTrace || lm.agentTrace || null,
        agentData: sm.agentData || lm.agentData || null,
        promptMsgId: sm.promptMsgId || lm.promptMsgId || null,
        text: (lm.editedAt || 0) > (sm.editedAt || 0) ? lm.text : sm.text,
        editedAt: Math.max(Number(lm.editedAt || 0), Number(sm.editedAt || 0)) || null,
        status: (lm.status === "read" || sm.status === "read") ? "read" : sm.status,
        _pending: false,
      });
    }
  }
  return Array.from(byId.values()).sort(compareMessages);
}

export function clearUserCache() {
  try {
    const rm = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX)) rm.push(k);
    }
    rm.forEach((k) => localStorage.removeItem(k));
  } catch {}
}

export function toast(msg, ms = 2200) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = "toast-pill";
  el.textContent = msg;
  stack.appendChild(el);
  setTimeout(() => el.remove(), ms);
}
