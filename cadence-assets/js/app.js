// cadence/js/app.js — Cadence Messenger Core Controller (Desktop Multi-Pane + Mobile Slide-Stack)
import {
  state, ICONS, hydrateIcons, esc, avatarHtml, formatChatListTime, formatLastSeen,
  dmId, saveAuth, loadSavedAuth, saveDraft, markChatReadLocal, toast, formatBytes, formatDur,
  isOwnerEntity, isVerifiedEntity, verifiedBadgeHtml, buildInviteUrl, extractInviteCode, copyTextSafe,
  cacheGet, cacheSet, loadChatMsgsCache, saveChatMsgsCache, mergeMessageLists, clearUserCache, compareMessages,
} from "./state.js";
import { api, CadenceLiveClient } from "./api.js";
import { cadenceUploadFile, VoiceRecorder, compressAvatar } from "./media.js";
import { renderMessages, renderRichText, buildAgentCardHtml, buildAgentRunHtml } from "./ui-chat.js";
import {
  openProfileModal, openNewChatModal, openCreateGroupModal, openPollModal,
  openStatusComposer, openStoryViewer, openLightbox, openEmojiPicker,
  openMessageMenu, openForwardModal, openCommandPalette, openSettingsModal,
  openConfirmModal, openAlertModal, openTempMailModal,
} from "./ui-modals.js";

let pendingJoinCode = extractInviteCode(new URLSearchParams(window.location.search).get("join") || "");

const $ = (id) => document.getElementById(id);
const live = new CadenceLiveClient(handleLiveEvent, handleConnChange);
const recorder = new VoiceRecorder();
let pollTimer = null, presenceTimer = null, typingSent = false, typingTimeout = null;
let audioCtx = null;

function playChime(type = "in") {
  if (!state.settings.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(type === "in" ? 740 : 520, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(type === "in" ? 980 : 660, audioCtx.currentTime + 0.08);
    g.gain.setValueAtTime(0.05, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);
    osc.connect(g); g.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + 0.17);
  } catch {}
}

function showBrowserNotif(title, body) {
  if (!state.settings.notifications || !("Notification" in window) || Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  try { new Notification(title, { body, icon: "/icons/as-cadence.svg" }); } catch {}
}

function applyAppearance(s) {
  document.documentElement.setAttribute("data-accent", s.accent || "ember");
  document.documentElement.setAttribute("data-density", s.density || "comfortable");
  const sc = $("chatScroll");
  if (sc) {
    sc.classList.remove("wp-dots", "wp-grid", "wp-glow");
    if (s.wallpaper && s.wallpaper !== "none") sc.classList.add(`wp-${s.wallpaper}`);
  }
}

function handleConnChange(connected) {
  const dot = $("connDot");
  if (!dot) return;
  dot.classList.remove("live", "off");
  if (connected) dot.classList.add("live");
  else if (!state.relayOnline) dot.classList.add("off");
}

function setMobileView(view) {
  $("cadenceApp").dataset.view = view;
}

function updateProfileSlots() {
  const btn = $("railProfileBtn");
  if (btn && state.user) btn.innerHTML = avatarHtml(state.user, 34, { dot: true });
}

function renderStatusStrip() {
  const strip = $("statusStrip");
  if (!strip) return;
  const myU = (state.user?.username || "").toLowerCase();
  const grouped = new Map();
  for (const s of state.statuses) {
    const k = (s.username || "").toLowerCase();
    if (!grouped.has(k)) grouped.set(k, []);
    grouped.get(k).push(s);
  }
  const addChip = `<button type="button" class="st-chip" id="addStatusChip">
    ${avatarHtml(state.user, 44, { badge: `<span class="st-add-badge">+</span>` })}
    <span class="st-chip-name">You</span>
  </button>`;
  const others = Array.from(grouped.entries()).map(([uname, items]) => {
    const first = items[0];
    const allSeen = items.every((i) => (i.viewers || []).includes(myU));
    return `<button type="button" class="st-chip" data-story-u="${esc(uname)}">
      ${avatarHtml({ username: uname, displayName: first.displayName, pfp: first.pfp }, 44, { ring: allSeen ? "seen" : "new" })}
      <span class="st-chip-name">${esc(uname === myU ? "My status" : (first.displayName || uname).split(" ")[0])}</span>
    </button>`;
  }).join("");
  strip.innerHTML = addChip + others;
  strip.querySelector("#addStatusChip").onclick = () => openStatusComposer((st) => {
    state.statuses.unshift(st);
    renderStatusStrip();
  });
  strip.querySelectorAll("[data-story-u]").forEach((b) => {
    b.onclick = () => {
      const items = grouped.get(b.dataset.storyU) || [];
      openStoryViewer(items, 0, (delId) => {
        state.statuses = state.statuses.filter((x) => x.id !== delId);
        renderStatusStrip();
      });
    };
  });
}

function sanitizeConvos(list) {
  if (!Array.isArray(list)) return [];
  const myU = (state.user?.username || "").toLowerCase();
  const out = [];
  const seen = new Set();
  for (const raw of list) {
    if (!raw || !raw.id) continue;
    const id = String(raw.id);
    const handle = String(raw.handle || "").toLowerCase();
    // Never allow fake mixed usernames like ai_tunsa_<user> or saved_<user> as DM contacts!
    if (id.startsWith("ai_tunsa_") || handle.startsWith("ai_tunsa_")) {
      if (id !== `ai_tunsa_${myU}`) continue;
      if (!seen.has(id)) {
        seen.add(id);
        out.push({
          ...raw,
          id,
          type: "ai",
          handle: "tunsa",
          name: "TUNSA AI",
          pfp: "/icons/tunsa-ai.svg",
          verified: true,
          unread: 0,
        });
      }
      continue;
    }
    if (id.startsWith("saved_") || handle.startsWith("saved_")) {
      if (id !== `saved_${myU}`) continue;
      if (!seen.has(id)) {
        seen.add(id);
        out.push({ ...raw, id, type: "saved", handle: "saved", name: "Saved Messages", unread: 0 });
      }
      continue;
    }
    if (!seen.has(id)) {
      seen.add(id);
      out.push(raw);
    }
  }
  return out;
}

function getAllChatsMerged() {
  const byId = new Map();
  for (const c of sanitizeConvos(state.conversations)) byId.set(c.id, c);
  for (const g of state.groups) {
    if (!byId.has(g.id)) {
      byId.set(g.id, {
        id: g.id,
        type: g.type || "group",
        handle: g.id,
        name: g.name,
        pfp: g.avatar || null,
        description: g.description || "",
        members: g.members || [],
        admins: g.admins || [],
        owner: g.owner,
        verified: Boolean(g.verified || (g.owner || "").toLowerCase() === "as"),
        inviteCode: g.inviteCode,
        isPublic: g.isPublic,
        unread: 0,
        lastMessage: null,
      });
    } else {
      Object.assign(byId.get(g.id), {
        name: g.name,
        pfp: g.avatar || byId.get(g.id).pfp,
        description: g.description || "",
        members: g.members || [],
        admins: g.admins || [],
        owner: g.owner,
        verified: Boolean(g.verified || (g.owner || "").toLowerCase() === "as"),
        inviteCode: g.inviteCode,
        isPublic: g.isPublic,
        type: g.type || byId.get(g.id).type,
      });
    }
  }
  const aiId = `ai_tunsa_${(state.user?.username || "").toLowerCase()}`;
  const prevAi = byId.get(aiId);
  byId.set(aiId, {
    ...(prevAi || {}),
    id: aiId,
    type: "ai",
    handle: "tunsa",
    name: "TUNSA AI",
    pfp: "/icons/tunsa-ai.svg",
    verified: true,
    unread: 0,
    lastMessage: prevAi?.lastMessage || null,
  });
  const savedId = `saved_${(state.user?.username || "").toLowerCase()}`;
  const prevSaved = byId.get(savedId);
  byId.set(savedId, {
    ...(prevSaved || {}),
    id: savedId,
    type: "saved",
    handle: "saved",
    name: "Saved Messages",
    pfp: null,
    unread: 0,
    lastMessage: prevSaved?.lastMessage || null,
  });
  return Array.from(byId.values());
}

function clampUnreadList(list) {
  if (!Array.isArray(list)) return list;
  const myU = (state.user?.username || "").toLowerCase();
  for (const c of list) {
    const readAt = Number(state.localReadAt[c.id] || 0);
    const lastTs = Number(c.lastMessage?.time || 0);
    if (c.id === state.activeChatId || (readAt > 0 && lastTs > 0 && lastTs <= readAt)) {
      c.unread = 0;
      continue;
    }
    const cachedMsgs = state.messages[c.id];
    if (readAt > 0 && Array.isArray(cachedMsgs) && cachedMsgs.length > 0) {
      const realUnread = cachedMsgs.filter((m) =>
        String(m.sender || "").toLowerCase() !== myU &&
        !m.deletedForAll &&
        Number(m.timestamp || 0) > readAt
      ).length;
      c.unread = Math.min(Number(c.unread || 0), realUnread);
    }
  }
  return list;
}

function renderSidebar() {
  const listEl = $("convoList");
  const myU = (state.user?.username || "").toLowerCase();
  const pinnedSet = new Set(state.prefs.pinned || []);
  const mutedSet = new Set(state.prefs.muted || []);
  const archSet = new Set(state.prefs.archived || []);

  // Update total unread badge on desktop rail & mobile bottom tab
  const totalUnread = state.conversations.reduce((s, c) => s + (mutedSet.has(c.id) ? 0 : (c.unread || 0)), 0);
  [$("railUnreadBadge"), $("mobUnreadBadge")].forEach((b) => {
    if (!b) return;
    b.textContent = totalUnread > 99 ? "99+" : String(totalUnread);
    b.classList.toggle("hidden", totalUnread <= 0);
  });

  if (state.navTab === "starred") {
    $("sideTitle").innerHTML = `starred<span class="brand-dot">.</span>`;
    const starred = state.prefs.starred || [];
    if (!starred.length) { listEl.innerHTML = `<div class="side-empty">No starred messages</div>`; return; }
    listEl.innerHTML = starred.map((s) => `<button type="button" class="convo-item" data-jump-chat="${esc(s.chatId)}" data-jump-mid="${esc(s.id)}">
      <div class="convo-meta">
        <div class="convo-top"><span class="convo-name">${esc(s.senderName || s.sender)}</span><span class="convo-time">${formatChatListTime(s.timestamp)}</span></div>
        <div class="convo-preview">${esc(s.text || `[${s.mediaType || "media"}]`)}</div>
      </div>
    </button>`).join("");
    listEl.querySelectorAll("[data-jump-chat]").forEach((b) => {
      b.onclick = async () => {
        const c = getAllChatsMerged().find((x) => x.id === b.dataset.jumpChat);
        if (c) { await openChat(c); jumpToMessage(b.dataset.jumpMid); }
      };
    });
    return;
  }

  if (state.navTab === "status") {
    $("sideTitle").innerHTML = `moments<span class="brand-dot">.</span>`;
    const grouped = new Map();
    for (const s of state.statuses) {
      const k = s.username.toLowerCase();
      if (!grouped.has(k)) grouped.set(k, []);
      grouped.get(k).push(s);
    }
    listEl.innerHTML = `<button type="button" class="convo-item" id="sideNewStatusBtn">
      ${avatarHtml(state.user, 44, { badge: `<span class="st-add-badge">+</span>` })}
      <div class="convo-meta"><span class="convo-name">New status</span><span class="convo-preview">24h update</span></div>
    </button>` + Array.from(grouped.entries()).map(([un, items]) => `<button type="button" class="convo-item" data-open-st="${esc(un)}">
      ${avatarHtml({ username: un, displayName: items[0].displayName, pfp: items[0].pfp }, 44, { ring: "new" })}
      <div class="convo-meta">
        <div class="convo-top"><span class="convo-name">${esc(items[0].displayName || un)}</span><span class="convo-time">${formatChatListTime(items[0].createdAt)}</span></div>
        <span class="convo-preview">${items.length} ${items.length === 1 ? "update" : "updates"}</span>
      </div>
    </button>`).join("");
    listEl.querySelector("#sideNewStatusBtn").onclick = () => openStatusComposer((st) => { state.statuses.unshift(st); renderStatusStrip(); renderSidebar(); });
    listEl.querySelectorAll("[data-open-st]").forEach((b) => b.onclick = () => openStoryViewer(grouped.get(b.dataset.openSt), 0, (id) => { state.statuses = state.statuses.filter((x) => x.id !== id); renderStatusStrip(); renderSidebar(); }));
    return;
  }

  $("sideTitle").innerHTML = state.navTab === "groups"
    ? `groups<span class="brand-dot">.</span>`
    : `cadence<span class="brand-dot">.</span>`;
  const q = state.searchQuery.toLowerCase().trim();
  let items = getAllChatsMerged().filter((c) => {
    const isArch = archSet.has(c.id);
    if (state.filter === "archived") return isArch;
    if (isArch) return false;
    if (state.navTab === "groups" && c.type !== "group" && c.type !== "channel") return false;
    if (state.filter === "groups" && c.type !== "group" && c.type !== "channel") return false;
    if (state.filter === "direct" && c.type !== "direct") return false;
    if (state.filter === "unread" && !(c.unread > 0)) return false;
    if (q && !(`${c.name} ${c.handle || ""}`).toLowerCase().includes(q)) return false;
    return true;
  });

  items.sort((a, b) => {
    const pa = pinnedSet.has(a.id) ? 1 : 0;
    const pb = pinnedSet.has(b.id) ? 1 : 0;
    if (pa !== pb) return pb - pa;
    return (b.lastMessage?.time || 0) - (a.lastMessage?.time || 0);
  });

  if (!items.length) {
    listEl.innerHTML = `<div class="side-empty"><span>No conversations</span><button type="button" class="btn btn-ghost" id="sideEmptyBtn" style="height:32px;font-size:12px;">New Chat</button></div>`;
    listEl.querySelector("#sideEmptyBtn")?.addEventListener("click", () => $("newChatBtn").click());
    return;
  }

  listEl.innerHTML = items.map((c) => {
    const active = c.id === state.activeChatId;
    const pres = c.type === "direct" ? (state.presence[(c.handle || "").toLowerCase()] || {}) : null;
    const typingSet = state.typing[c.id];
    const draft = state.drafts[c.id];
    let preview = c.lastMessage?.text || (c.lastMessage?.mediaType ? `[${c.lastMessage.mediaType}]` : (c.type === "saved" ? "Notes & files" : ""));
    let pCls = "";
    if (typingSet && typingSet.size > 0) { preview = "typing..."; pCls = " typing"; }
    else if (draft && !active) { preview = `Draft: ${draft}`; pCls = " draft"; }
    else if (c.lastMessage?.sender?.toLowerCase() === myU) preview = `You: ${preview}`;
    const isMuted = mutedSet.has(c.id);
    const isPinned = pinnedSet.has(c.id);
    const unread = c.unread || 0;

    return `<button type="button" class="convo-item${active ? " active" : ""}" data-cid="${esc(c.id)}">
      ${c.type === "saved"
        ? `<div class="av" style="width:44px;height:44px;"><div class="av-inner" style="background:var(--accent);">${ICONS.bookmark}</div></div>`
        : avatarHtml({ ...c, ...(pres || {}) }, 44, { dot: c.type === "direct" })}
      <div class="convo-meta">
        <div class="convo-top">
          <div class="convo-name-row">
            <span class="convo-name">${esc(c.name)}</span>
            ${isVerifiedEntity(c) ? verifiedBadgeHtml(14) : ""}
          </div>
          <span class="convo-time${unread > 0 ? " unread" : ""}">${formatChatListTime(c.lastMessage?.time)}</span>
        </div>
        <div class="convo-bot">
          <span class="convo-preview${pCls}">${esc(preview)}</span>
          <span class="convo-badges">
            ${isPinned ? `<span style="color:var(--text-mute);">${ICONS.pin}</span>` : ""}
            ${isMuted ? `<span style="color:var(--text-mute);">${ICONS.mute}</span>` : ""}
            ${unread > 0 ? `<span class="unread-pill${isMuted ? " muted" : ""}">${unread}</span>` : ""}
          </span>
        </div>
      </div>
    </button>`;
  }).join("");

  listEl.querySelectorAll("[data-cid]").forEach((btn) => {
    btn.onclick = () => {
      const c = items.find((x) => x.id === btn.dataset.cid);
      if (c) openChat(c);
    };
    btn.oncontextmenu = (e) => {
      e.preventDefault();
      const c = items.find((x) => x.id === btn.dataset.cid);
      if (c) openChatContextMenu(c, e.clientX, e.clientY);
    };
  });
}

function openChatContextMenu(chat, cx, cy) {
  const root = $("popoverRoot");
  const pinned = (state.prefs.pinned || []).includes(chat.id);
  const muted = (state.prefs.muted || []).includes(chat.id);
  const archived = (state.prefs.archived || []).includes(chat.id);
  const x = Math.min(window.innerWidth - 200, cx);
  const y = Math.min(window.innerHeight - 180, cy);
  root.innerHTML = `<div class="ctx-menu" style="left:${x}px;top:${y}px;">
    <button type="button" class="ctx-item" data-cp="pin">${ICONS.pin}<span>${pinned ? "Unpin" : "Pin"}</span></button>
    <button type="button" class="ctx-item" data-cp="mute">${ICONS.mute}<span>${muted ? "Unmute" : "Mute"}</span></button>
    <button type="button" class="ctx-item" data-cp="arch">${ICONS.archive}<span>${archived ? "Unarchive" : "Archive"}</span></button>
  </div>`;
  const togglePref = async (key) => {
    const arr = new Set(state.prefs[key] || []);
    if (arr.has(chat.id)) arr.delete(chat.id); else arr.add(chat.id);
    state.prefs[key] = Array.from(arr);
    renderSidebar();
    await api.updatePrefs({ [key]: state.prefs[key] }).catch(() => {});
  };
  root.querySelector('[data-cp="pin"]').onclick = () => { togglePref("pinned"); root.innerHTML = ""; };
  root.querySelector('[data-cp="mute"]').onclick = () => { togglePref("muted"); root.innerHTML = ""; };
  root.querySelector('[data-cp="arch"]').onclick = () => { togglePref("archived"); root.innerHTML = ""; };
  setTimeout(() => {
    const cl = (e) => { if (!e.target.closest(".ctx-menu")) { root.innerHTML = ""; document.removeEventListener("click", cl); } };
    document.addEventListener("click", cl);
  }, 10);
}

function updateChatHeader() {
  const c = state.activeChat;
  if (!c) return;
  const pres = c.type === "direct" ? (state.presence[(c.handle || "").toLowerCase()] || {}) : null;
  const typingSet = state.typing[c.id];
  $("chatHeadAvatar").innerHTML = c.type === "saved"
    ? `<div class="av" style="width:36px;height:36px;"><div class="av-inner" style="background:var(--accent);">${ICONS.bookmark}</div></div>`
    : avatarHtml({ ...c, ...(pres || {}) }, 36, { dot: c.type === "direct" });
  $("chatHeadName").textContent = c.name;
  $("chatHeadBadges").innerHTML = isVerifiedEntity(c) ? verifiedBadgeHtml(15) : "";

  const sub = $("chatHeadSub");
  sub.classList.remove("online", "typing");
  if (typingSet && typingSet.size > 0) {
    sub.textContent = "typing...";
    sub.classList.add("typing");
  } else if (c.type === "ai") {
    sub.innerHTML = `<span class="ai-tag-pill">ASCloud</span>`;
  } else if (c.type === "saved") {
    sub.textContent = "Cloud notes";
  } else if (c.type === "direct") {
    const txt = pres?.statusText ? `${pres.statusEmoji || ""} ${pres.statusText}`.trim() : formatLastSeen(pres?.lastSeen || c.lastSeen, pres?.online);
    sub.textContent = txt;
    if (pres?.online) sub.classList.add("online");
  } else {
    sub.textContent = `${(c.members?.length || 0) || ""} ${c.type === "channel" ? "channel" : "members"}`.trim();
  }

  // Blocked Banner
  const blk = $("blockedBanner");
  if (c.type === "direct" && (c.isBlocked || c.hasBlockedMe)) {
    blk.classList.remove("hidden");
    $("blockedBannerText").textContent = c.isBlocked ? "Contact blocked" : "You are blocked";
    $("blockedUnblockBtn").classList.toggle("hidden", !c.isBlocked);
  } else blk.classList.add("hidden");

  // Pinned Ribbon
  const msgs = state.messages[c.id] || [];
  const pinned = msgs.filter((m) => m.pinned && !m.deletedForAll);
  const pinBar = $("pinBar");
  if (pinned.length) {
    const latest = pinned[pinned.length - 1];
    pinBar.classList.remove("hidden");
    $("pinBarText").innerHTML = `<strong>Pinned</strong>${esc(latest.text || `[${latest.mediaType || "media"}]`)}`;
    pinBar.onclick = (e) => { if (!e.target.closest("#pinCloseBtn")) jumpToMessage(latest.id); };
    $("pinCloseBtn").onclick = async () => {
      latest.pinned = false;
      updateChatHeader();
      renderCurrentMessages(false);
      await api.pinMessage(c.id, latest.id, false).catch(() => {});
    };
  } else pinBar.classList.add("hidden");
}

function renderCurrentMessages(scrollToBottom = false) {
  const c = state.activeChat;
  if (!c) return;
  const sc = $("chatScroll");
  const nearBottom = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 120;
  const msgs = state.messages[c.id] || [];
  const myU = (state.user?.username || "").toLowerCase();

  renderMessages($("messagesInner"), msgs, {
    onReact: (mid, emoji) => toggleReaction(c.id, mid, emoji),
    onReply: (m) => setReplyTo(m),
    onJump: (mid) => jumpToMessage(mid),
    onLightbox: (url, type, name) => openLightbox(url, type, name),
    onPollVote: (mid, idx) => votePoll(c.id, mid, idx),
    onOpenTempMail: (addr, tok) => openTempMailModal({ address: addr, inboxToken: tok }),
    onStarter: (promptText) => {
      if (!state.activeChatId) return;
      sendPayload(state.activeChatId, { text: promptText });
    },
    onOpenUser: async (uname) => {
      const res = await api.getUser(uname).catch(() => null);
      if (res?.user) openChat({
        id: dmId(myU, res.user.username), type: "direct", handle: res.user.username,
        name: res.user.displayName || res.user.username, pfp: res.user.pfp, bio: res.user.bio,
        role: res.user.role, verified: Boolean(res.user.verified),
        isBlocked: Boolean(res.user.isBlocked), hasBlockedMe: Boolean(res.user.hasBlockedMe), unread: 0,
      });
    },
    onMenu: (m, rect) => openMessageMenu(m, rect, (m.sender || "").toLowerCase() === myU, {
      onReact: (mid, emoji) => toggleReaction(c.id, mid, emoji),
      reply: (msg) => setReplyTo(msg),
      copy: (msg) => { navigator.clipboard?.writeText(msg.text || ""); toast("Copied"); },
      forward: (msg) => openForwardModal(msg, (targetChat, fm) => sendPayload(targetChat.id, { text: fm.text, mediaType: fm.mediaType, mediaUrl: fm.mediaUrl, mediaMeta: fm.mediaMeta, forwardedFrom: fm.senderName || fm.sender })),
      pin: async (msg) => { msg.pinned = !msg.pinned; updateChatHeader(); renderCurrentMessages(false); await api.pinMessage(c.id, msg.id, msg.pinned).catch(() => {}); },
      star: async (msg) => {
        const arr = [...(state.prefs.starred || [])];
        const i = arr.findIndex((x) => x.id === msg.id);
        if (i >= 0) arr.splice(i, 1);
        else arr.unshift({ id: msg.id, chatId: c.id, sender: msg.sender, senderName: msg.senderName, text: msg.text, mediaType: msg.mediaType, timestamp: msg.timestamp });
        state.prefs.starred = arr;
        toast(i >= 0 ? "Unstarred" : "Starred");
        await api.updatePrefs({ starred: arr }).catch(() => {});
      },
      edit: (msg) => {
        state.editingMsg = msg; state.replyTo = null;
        $("composerInput").value = msg.text || "";
        syncComposerCtx(); syncSendBtn(); $("composerInput").focus();
      },
      delMe: async (msg) => {
        msg.deletedFor = Array.from(new Set([...(msg.deletedFor || []), myU]));
        renderCurrentMessages(false);
        await api.deleteMessage(c.id, msg.id, false).catch(() => {});
      },
      delAll: async (msg) => {
        msg.deletedForAll = true; msg.text = ""; msg.mediaUrl = null;
        renderCurrentMessages(false);
        await api.deleteMessage(c.id, msg.id, true).catch(() => {});
      },
    }),
  });

  const typingSet = state.typing[c.id];
  $("typingRow").classList.toggle("hidden", !(typingSet && typingSet.size > 0));

  if (scrollToBottom || nearBottom) {
    requestAnimationFrame(() => { sc.scrollTop = sc.scrollHeight; });
  }
}

function jumpToMessage(mid) {
  const el = document.querySelector(`.msg-row[data-mid="${CSS.escape(mid)}"]`);
  if (!el) return toast("Message not loaded");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 1400);
}

function setReplyTo(msg) {
  state.replyTo = msg;
  state.editingMsg = null;
  syncComposerCtx();
  $("composerInput").focus();
}

function syncComposerCtx() {
  const box = $("composerCtx");
  if (state.editingMsg) {
    box.classList.remove("hidden");
    $("composerCtxTitle").textContent = "Editing";
    $("composerCtxSub").textContent = state.editingMsg.text || "";
  } else if (state.replyTo) {
    box.classList.remove("hidden");
    $("composerCtxTitle").textContent = state.replyTo.senderName || state.replyTo.sender;
    $("composerCtxSub").textContent = state.replyTo.text || `[${state.replyTo.mediaType || "media"}]`;
  } else {
    box.classList.add("hidden");
  }
}

function syncSendBtn() {
  const hasText = Boolean($("composerInput").value.trim());
  $("sendBtn").classList.toggle("hidden", !hasText);
  $("micBtn").classList.toggle("hidden", hasText);
}

async function openChat(chat) {
  state.activeChatId = chat.id;
  state.activeChat = chat;
  state.replyTo = null;
  state.editingMsg = null;
  state.chatSearchQuery = "";
  $("chatSearchBar").classList.add("hidden");
  syncComposerCtx();

  $("emptyStage").classList.add("hidden");
  $("activeChatView").classList.remove("hidden");
  $("composerInput").value = state.drafts[chat.id] || "";
  syncSendBtn();
  setMobileView("chat");

  // Clear unread synchronously in 0ms on click (never wait for network!)
  const clickReadTs = Date.now();
  chat.unread = 0;
  const inListSync = state.conversations.find((x) => x.id === chat.id);
  if (inListSync) inListSync.unread = 0;
  markChatReadLocal(chat.id, clickReadTs);

  updateChatHeader();
  renderSidebar();

  // Cache-first 0ms load! Paint cached messages synchronously before network call.
  const cachedDisk = loadChatMsgsCache(chat.id);
  const existingMem = Array.isArray(state.messages[chat.id]) ? state.messages[chat.id] : [];
  const mergedLocal = mergeMessageLists(cachedDisk, existingMem);
  if (mergedLocal.length > 0) {
    state.messages[chat.id] = mergedLocal;
    renderCurrentMessages(true);
  } else {
    state.messages[chat.id] = [];
    if (chat.type === "ai") renderCurrentMessages(true);
    else $("messagesInner").innerHTML = `<div class="side-empty">Loading...</div>`;
  }

  try {
    const res = await api.getMessages(chat.id);
    if (Array.isArray(res.messages)) {
      const merged = mergeMessageLists(state.messages[chat.id] || [], res.messages);
      state.messages[chat.id] = merged;
      saveChatMsgsCache(chat.id, merged);
      if (state.activeChatId === chat.id) {
        updateChatHeader();
        // Avoid hard redraw if an AI response is actively streaming in this chat
        const isStreamingNow = merged.some((m) => m._thinking || m._streaming);
        if (!isStreamingNow) renderCurrentMessages(false);
      }
    }
    const nowRead = Date.now();
    const lastMsgTs = (state.messages[chat.id] || []).reduce((mx, m) => Math.max(mx, Number(m.timestamp || 0)), 0);
    const finalReadTs = Math.max(nowRead, lastMsgTs);
    chat.unread = 0;
    const inList = state.conversations.find((x) => x.id === chat.id);
    if (inList) inList.unread = 0;
    markChatReadLocal(chat.id, finalReadTs);
    renderSidebar();
    live.send({ type: "message:read", chatId: chat.id });
    if (chat.type !== "saved" && chat.type !== "ai") {
      api.markRead(chat.id).catch(() => {});
      api.updatePrefs({ readAt: state.localReadAt }).catch(() => {});
    }
  } catch {}
  if (state.infoOpen) renderInspector();
}

async function sendPayload(chatId, extra = {}) {
  const text = (extra.text ?? "").trim();
  if (!text && !extra.mediaUrl && !extra.poll) return;
  const maxExisting = (state.messages[chatId] || []).reduce((mx, x) => Math.max(mx, Number(x.timestamp || 0)), 0);
  const lockTs = Math.max(Date.now(), maxExisting + 2);
  const cid = `cm_${lockTs}_${Math.random().toString(36).slice(2, 7)}`;
  const msg = {
    id: cid,
    chatId,
    sender: state.user.username,
    senderName: state.user.displayName || state.user.username,
    senderPfp: state.user.pfp || null,
    recipient: state.activeChat?.type === "direct" ? state.activeChat.handle : null,
    text,
    mediaType: extra.mediaType || null,
    mediaUrl: extra.mediaUrl || null,
    mediaMeta: extra.mediaMeta || null,
    duration: extra.duration || null,
    forwardedFrom: extra.forwardedFrom || null,
    poll: extra.poll || null,
    replyTo: state.replyTo ? {
      id: state.replyTo.id,
      sender: state.replyTo.sender,
      senderName: state.replyTo.senderName || state.replyTo.sender,
      text: state.replyTo.text || "",
      mediaType: state.replyTo.mediaType || null,
    } : null,
    reactions: {},
    timestamp: lockTs,
    status: "sent",
    _pending: true,
  };

  if (!state.messages[chatId]) state.messages[chatId] = [];
  state.messages[chatId].push(msg);
  state.messages[chatId].sort(compareMessages);
  saveChatMsgsCache(chatId, state.messages[chatId]);
  if (chatId === state.activeChatId) renderCurrentMessages(true);
  updateConvoPreview(chatId, msg);
  playChime("out");

  // Push instantly over WebSocket if live, AND persist via edge API
  const sentWs = live.send({ type: "message:send", clientId: cid, ...msg });
  try {
    const res = await api.sendMessage(msg);
    if (res.message) {
      const idx = state.messages[chatId].findIndex((x) => x.id === cid || x.id === res.message.id);
      const ackMsg = {
        ...res.message,
        timestamp: Math.min(Number(msg.timestamp || lockTs), Number(res.message.timestamp || lockTs)),
        _pending: false,
      };
      if (idx >= 0) state.messages[chatId][idx] = ackMsg;
      else state.messages[chatId].push(ackMsg);
      state.messages[chatId].sort(compareMessages);
      saveChatMsgsCache(chatId, state.messages[chatId]);
      if (chatId === state.activeChatId && !state.messages[chatId].some((m) => m._thinking || m._streaming)) {
        renderCurrentMessages(false);
      }
    }
  } catch (err) {
    if (!sentWs) toast(err.message);
  }

  // Auto-trigger TUNSA AI on @tunsa mention in ANY chat or inside dedicated Tunsa AI chat!
  if (!extra.isAi && (chatId.startsWith("ai_tunsa_") || /@tunsa\b/i.test(text))) {
    triggerTunsaAi(chatId, msg);
  }
}

function guessAgentPlan(rawText) {
  const t = String(rawText || "");
  if (/\btnsa_[A-Za-z0-9_-]{10,}\b/.test(t)) {
    return {
      stage: "EDITING SITE",
      steps: ["Verifying edit key (HMAC)", "Loading deployed files", "Applying changes in place", "Redeploying live update"],
      tickers: ["auth.verifyKey()", "store.readFiles()", "editor.patchHtml()", "edge.redeploy()"],
    };
  }
  if (/\b(temp\s*-?\s*mail|temporary\s*(e-?mail|mail)|disposable\s*(e-?mail|mail)|burner\s*mail|\/tempmail)\b/i.test(t)) {
    return {
      stage: "TEMP MAIL",
      steps: ["Connecting mail gateway", "Provisioning disposable inbox", "Sealing encrypted token"],
      tickers: ["mail.connect()", "inbox.provision()", "crypto.sealToken()"],
    };
  }
  if (/\b(website|web\s*site|web\s*page|webpage|landing\s*page|waitlist\s*page|home\s*page|bio\s*page|product\s*page|blog\s*page|storefront|portfolio|static\s*site|site|web\s*app|todo\s*app|quiz\s*app|dashboard)\b/i.test(t) && /\b(build|create|make|design|generate|deploy|host|publish|launch|craft|bana|banao|banado|bna)\b/i.test(t)) {
    return {
      stage: "BUILDING SITE",
      steps: ["Parsing site brief", "Drafting layout & CSS system", "Building interactive HTML/JS", "Running quality gate", "Deploying live static site"],
      tickers: ["plan.sections()", "ui.tokens()", "code.generate()", "audit.quality()", "edge.deploy()"],
    };
  }
  if (/\b(weather|mausam|forecast|temperature)\b/i.test(t)) {
    return {
      stage: "CALLING API",
      steps: ["Resolving city location", "Calling live weather API", "Building forecast card"],
      tickers: ["geo.resolve()", "api.fetch('weather')", "card.compose()"],
    };
  }
  if (/\b(crypto|btc|bitcoin|eth|solana|doge)\b/i.test(t)) {
    return {
      stage: "CALLING API",
      steps: ["Parsing coin symbols", "Calling live market API", "Computing USD / INR"],
      tickers: ["symbol.parse()", "api.fetch('markets')", "fx.compute()"],
    };
  }
  if (/\d+\s*[a-z]{3}\s+(?:to|in|into)\s+[a-z]{3}\b/i.test(t)) {
    return {
      stage: "CALLING API",
      steps: ["Parsing currency pair", "Fetching live FX rates", "Calculating conversion"],
      tickers: ["pair.parse()", "api.fetch('fx')", "math.convert()"],
    };
  }
  if (/\blyrics\b/i.test(t)) {
    return {
      stage: "FETCHING WEB",
      steps: ["Matching track title", "Querying lyrics index", "Formatting verses"],
      tickers: ["track.match()", "web.fetch('lyrics')", "text.format()"],
    };
  }
  if (/\b(news|headlines|space\s*news)\b/i.test(t)) {
    return {
      stage: "FETCHING WEB",
      steps: ["Polling live headline feed", "Ranking top stories", "Verifying article links"],
      tickers: ["feed.poll()", "rank.stories()", "link.verify()"],
    };
  }
  if (/\b(qr|wiki|wikipedia|define|meaning|tv|show|series|book|country|holidays|ip|dns|recipe|repo|pokemon|trivia|joke|quote|advice|fact|translate)\b/i.test(t)) {
    return {
      stage: "CALLING API",
      steps: ["Classifying agent tool", "Calling live public API", "Structuring result card"],
      tickers: ["intent.route()", "api.fetch('live')", "card.compose()"],
    };
  }
  if (/^\/?(play|song|music|audio|mp3|track)\b/i.test(t) || /\b(songs?|music|mp3|m4a|gaana|gana|track)\b/i.test(t)) {
    return {
      stage: "FETCHING AUDIO",
      steps: ["Parsing song query", "Searching music & YT index", "Matching HD cover art", "Preparing playable streams"],
      tickers: ["query.parse()", "index.search()", "art.enrich()", "audio.prepare()"],
    };
  }
  if (/\b(youtube|yt)\b/i.test(t)) {
    return {
      stage: "FETCHING WEB",
      steps: ["Parsing video query", "Querying YouTube index", "Ranking top results"],
      tickers: ["query.parse()", "web.fetch('video')", "rank.top5()"],
    };
  }
  return {
    stage: "THINKING",
    steps: ["Analyzing prompt context", "Generating ASCloud reply", "Verifying any links live"],
    tickers: ["context.load()", "ascloud.reason()", "link.verify()"],
  };
}

// Surgical 60 FPS in-place DOM typewriter (ZERO full-list innerHTML rebuild, ZERO flicker!)
function animateTunsaReveal(chatId, msgObj, fullText, agentData = null, agentTrace = null) {
  const words = fullText.split(/(\s+)/);
  let i = 0;
  let built = "";
  const chunk = words.length > 180 ? 5 : words.length > 80 ? 3 : 2;
  msgObj._thinking = false;
  msgObj._streaming = true;
  msgObj.text = "";
  msgObj.agentData = agentData || null;
  msgObj.agentTrace = agentTrace || null;

  // Initial render once to mount the single [data-stream-id] span
  if (chatId === state.activeChatId) renderCurrentMessages(true);

  const sc = $("chatScroll");
  const tick = () => {
    for (let k = 0; k < chunk && i < words.length; k++, i++) built += words[i];
    msgObj.text = built;

    if (chatId === state.activeChatId) {
      const span = document.querySelector(`[data-stream-id="${CSS.escape(msgObj.id)}"]`);
      if (span) {
        span.innerHTML = renderRichText(built) + (i < words.length ? `<span class="tunsa-caret"></span>` : "");
        if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < 220) {
          sc.scrollTop = sc.scrollHeight;
        }
      }
    }

    if (i < words.length) {
      requestAnimationFrame(() => setTimeout(tick, 18));
    } else {
      msgObj._streaming = false;
      msgObj.text = fullText;
      if (chatId === state.activeChatId && agentData) {
        const slot = document.querySelector(`[data-agent-id="${CSS.escape(msgObj.id)}"]`);
        if (slot) {
          slot.innerHTML = buildAgentCardHtml(agentData);
          slot.querySelectorAll(".track-art img").forEach((img) => {
            img.addEventListener("error", () => {
              const fb = document.createElement("span");
              fb.className = "track-art-fb";
              fb.textContent = "♪";
              img.replaceWith(fb);
            }, { once: true });
          });
          slot.querySelectorAll(".wiki-thumb, .country-flag, .info-thumb, .recipe-img, .poke-img").forEach((img) => {
            img.addEventListener("error", () => img.remove(), { once: true });
          });
          if (sc && sc.scrollHeight - sc.scrollTop - sc.clientHeight < 340) {
            requestAnimationFrame(() => { sc.scrollTop = sc.scrollHeight; });
          }
        }
      }
      saveChatMsgsCache(chatId, state.messages[chatId] || []);
      updateConvoPreview(chatId, msgObj);
    }
  };
  tick();
}

async function runMultiStageSiteBuild(chatId, promptMsg, tempId, waitMsg, startMs) {
  const spec = String(promptMsg.text || "").replace(/@tunsa\b/gi, "").replace(/^\/(site|deploy|build|web)\b\s*/i, "").trim();
  const realSteps = [];
  const stepNames = [
    "Architect blueprint & design tokens",
    "Design system & CSS (styles.css)",
    "Semantic layout & SVG art (index.html)",
    "Interactivity & widgets (app.js)",
    "QA audit & live multi-file deploy",
  ];
  const tickers = [
    "run1: architect.plan()",
    "run2: css.designSystem()",
    "run3: html.buildMarkup()",
    "run4: js.wireInteractions()",
    "run5: qa.auditAndDeploy()",
  ];
  waitMsg._plan = { stage: "BUILDING SITE", steps: stepNames, tickers };
  waitMsg._realSteps = realSteps;
  waitMsg._activeStep = 0;

  const paintStep = (activeIdx, tickerIdx, detail = null) => {
    waitMsg._activeStep = activeIdx;
    waitMsg._tickerIdx = tickerIdx;
    waitMsg._elapsedMs = Date.now() - startMs;
    if (chatId !== state.activeChatId) return;
    const card = document.querySelector(`[data-run-id="${CSS.escape(tempId)}"]`);
    if (!card) return;
    const tEl = card.querySelector("[data-ar-timer]");
    if (tEl) tEl.textContent = waitMsg._elapsedMs >= 1000 ? `${(waitMsg._elapsedMs / 1000).toFixed(1)}s` : `${waitMsg._elapsedMs}ms`;
    const cEl = card.querySelector("[data-ar-cmd]");
    if (cEl) cEl.textContent = detail || tickers[tickerIdx] || "agent.build()";
    card.querySelectorAll("[data-ar-step]").forEach((row) => {
      const idx = Number(row.dataset.arStep);
      const st = idx < activeIdx ? "done" : idx === activeIdx ? "active" : "pending";
      row.className = `ar-step ${st}`;
      const node = row.querySelector(".ar-node");
      if (node) node.innerHTML = st === "done" ? "✓" : st === "active" ? `<i class="ar-spin-dot"></i>` : "";
      const lbl = row.querySelector(".ar-lbl");
      if (lbl && realSteps[idx]?.detail) lbl.textContent = `${stepNames[idx]} · ${realSteps[idx].detail}`;
      const msEl = row.querySelector(".ar-step-ms");
      if (msEl) {
        if (st === "done" && realSteps[idx]?.ms) {
          const mv = realSteps[idx].ms;
          msEl.textContent = mv >= 1000 ? `${(mv / 1000).toFixed(1)}s` : `${Math.round(mv)}ms`;
        } else {
          msEl.textContent = st === "active" ? "live" : "";
        }
      }
    });
  };

  const withRetry = async (payload) => {
    try { return await api.siteBuildStep(payload); }
    catch { return await api.siteBuildStep(payload); }
  };

  // Run 1: Architect Plan
  paintStep(0, 0, "run1: planning sections & palette...");
  const r1 = await withRetry({ stage: "plan", spec });
  realSteps[0] = { label: stepNames[0], detail: r1.detail || "", ms: r1.ms || 0 };

  // Run 2: styles.css
  paintStep(1, 1, `run2: styling ${r1.plan?.title || "site"} (styles.css)...`);
  const r2 = await withRetry({ stage: "design_css", spec, plan: r1.plan });
  realSteps[1] = { label: stepNames[1], detail: r2.detail || "", ms: r2.ms || 0 };

  // Run 3: index.html
  paintStep(2, 2, "run3: writing semantic HTML & SVG art...");
  const r3 = await withRetry({ stage: "build_html", spec, plan: r1.plan, css: r2.css });
  realSteps[2] = { label: stepNames[2], detail: r3.detail || "", ms: r3.ms || 0 };

  // Run 4: app.js
  paintStep(3, 3, "run4: wiring filters, drawer, FAQ & forms...");
  const r4 = await withRetry({ stage: "build_js", spec, plan: r1.plan, html: r3.html });
  realSteps[3] = { label: stepNames[3], detail: r4.detail || "", ms: r4.ms || 0 };

  // Run 5: QA Audit & Live Multi-File Deploy
  paintStep(4, 4, "run5: auditing code & deploying 3 files...");
  const r5 = await api.siteBuildStep({
    stage: "qa_deploy",
    spec,
    plan: r1.plan,
    css: r2.css,
    html: r3.html,
    js: r4.js,
    chatId,
    userMsg: { ...promptMsg, _pending: false },
    replyTo: chatId.startsWith("ai_tunsa_") ? null : {
      id: promptMsg.id,
      sender: promptMsg.sender,
      senderName: promptMsg.senderName,
      text: promptMsg.text,
    },
    stepTimings: realSteps,
    totalMs: Date.now() - startMs,
  });
  return { message: r5.message };
}

async function triggerTunsaAi(chatId, promptMsg) {
  const tempId = `tunsa_wait_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const plan = guessAgentPlan(promptMsg.text);
  const isSiteBuild = plan.stage === "BUILDING SITE";
  const startMs = Date.now();
  const waitMsg = {
    id: tempId,
    chatId,
    sender: "tunsa",
    senderName: "TUNSA AI",
    senderPfp: "/icons/tunsa-ai.svg",
    senderVerified: true,
    isAi: true,
    promptMsgId: promptMsg.id,
    text: "",
    timestamp: Math.max(Date.now(), Number(promptMsg.timestamp || 0) + 2),
    status: "read",
    _thinking: true,
    _plan: plan,
    _activeStep: 0,
    _tickerIdx: 0,
    _elapsedMs: 0,
  };
  if (!state.messages[chatId]) state.messages[chatId] = [];
  state.messages[chatId].push(waitMsg);
  state.messages[chatId].sort(compareMessages);
  if (chatId === state.activeChatId) renderCurrentMessages(true);

  // 60 FPS live timer driver (for site builds, real step transitions happen as each run completes!)
  let aliveRun = true;
  const runTimer = setInterval(() => {
    if (!aliveRun) return;
    const elapsed = Date.now() - startMs;
    waitMsg._elapsedMs = elapsed;
    if (chatId !== state.activeChatId) return;
    const card = document.querySelector(`[data-run-id="${CSS.escape(tempId)}"]`);
    if (!card) return;
    const tEl = card.querySelector("[data-ar-timer]");
    if (tEl) tEl.textContent = elapsed >= 1000 ? `${(elapsed / 1000).toFixed(1)}s` : `${Math.round(elapsed)}ms`;
    if (!isSiteBuild) {
      const nextStep = Math.min(plan.steps.length - 1, Math.floor(elapsed / 850));
      const nextTick = Math.floor(elapsed / 650) % Math.max(1, plan.tickers.length);
      const stepChanged = nextStep !== waitMsg._activeStep;
      waitMsg._activeStep = nextStep;
      waitMsg._tickerIdx = nextTick;
      const cEl = card.querySelector("[data-ar-cmd]");
      if (cEl) cEl.textContent = plan.tickers[nextTick] || "agent.run()";
      if (stepChanged) {
        card.querySelectorAll("[data-ar-step]").forEach((row) => {
          const idx = Number(row.dataset.arStep);
          const st = idx < nextStep ? "done" : idx === nextStep ? "active" : "pending";
          row.className = `ar-step ${st}`;
          const node = row.querySelector(".ar-node");
          if (node) node.innerHTML = st === "done" ? "✓" : st === "active" ? `<i class="ar-spin-dot"></i>` : "";
          const msEl = row.querySelector(".ar-step-ms");
          if (msEl) msEl.textContent = st === "active" ? "live" : st === "done" ? "✓" : "";
        });
      }
    }
  }, 100);

  try {
    const res = isSiteBuild
      ? await runMultiStageSiteBuild(chatId, promptMsg, tempId, waitMsg, startMs)
      : await api.tunsaReply({
          chatId,
          prompt: promptMsg.text || "",
          userMsg: { ...promptMsg, _pending: false },
          replyTo: chatId.startsWith("ai_tunsa_") ? null : {
            id: promptMsg.id,
            sender: promptMsg.sender,
            senderName: promptMsg.senderName,
            text: promptMsg.text,
          },
        });
    aliveRun = false;
    clearInterval(runTimer);
    const aiMsg = res.message;
    if (!aiMsg?.text) throw new Error("Empty response");

    // Brief satisfying checkmark completion flash before collapsing into trace pill!
    waitMsg._planDone = true;
    waitMsg._elapsedMs = aiMsg.agentTrace?.totalMs || (Date.now() - startMs);
    waitMsg._realSteps = aiMsg.agentTrace?.steps || null;
    if (aiMsg.agentTrace?.steps?.length) {
      waitMsg._plan = {
        ...waitMsg._plan,
        stage: aiMsg.agentTrace.stage || waitMsg._plan.stage,
        steps: aiMsg.agentTrace.steps.map((s) => s.label),
      };
    }
    if (chatId === state.activeChatId) {
      const oldCard = document.querySelector(`[data-run-id="${CSS.escape(tempId)}"]`);
      if (oldCard) oldCard.outerHTML = buildAgentRunHtml(waitMsg);
    }
    await new Promise((ok) => setTimeout(ok, 280));

    const list = state.messages[chatId] || [];
    const liveObj = {
      ...aiMsg,
      promptMsgId: aiMsg.promptMsgId || promptMsg.id,
      timestamp: Math.max(Number(aiMsg.timestamp || Date.now()), Number(promptMsg.timestamp || 0) + 2),
      _thinking: false,
      _streaming: true,
      text: "",
      agentData: aiMsg.agentData || null,
      agentTrace: aiMsg.agentTrace || null,
    };
    // Remove tempId AND any poll-arrived duplicate of aiMsg.id during completion flash
    for (let j = list.length - 1; j >= 0; j--) {
      if (list[j].id === tempId || list[j].id === aiMsg.id) list.splice(j, 1);
    }
    list.push(liveObj);
    list.sort(compareMessages);
    saveChatMsgsCache(chatId, list);
    animateTunsaReveal(chatId, liveObj, aiMsg.text, aiMsg.agentData || null, aiMsg.agentTrace || null);
  } catch (err) {
    aliveRun = false;
    clearInterval(runTimer);
    const list = state.messages[chatId] || [];
    const idx = list.findIndex((x) => x.id === tempId);
    if (idx >= 0) list.splice(idx, 1);
    if (chatId === state.activeChatId) renderCurrentMessages(false);
    toast(err.message || "TUNSA AI unavailable");
  }
}

async function handleSend() {
  const inp = $("composerInput");
  const text = inp.value.trim();
  if (!text || !state.activeChatId) return;

  if (state.editingMsg) {
    const m = state.editingMsg;
    m.text = text; m.editedAt = Date.now();
    state.editingMsg = null;
    inp.value = ""; inp.style.height = ""; syncComposerCtx(); syncSendBtn();
    saveDraft(state.activeChatId, "");
    renderCurrentMessages(false);
    await api.editMessage(state.activeChatId, m.id, text).catch((e) => toast(e.message));
    return;
  }

  inp.value = ""; inp.style.height = ""; syncSendBtn();
  saveDraft(state.activeChatId, "");
  await sendPayload(state.activeChatId, { text });
  state.replyTo = null; syncComposerCtx();
  live.send({ type: "typing", chatId: state.activeChatId, isTyping: false });
}

function updateConvoPreview(chatId, msg) {
  let c = state.conversations.find((x) => x.id === chatId);
  if (!c) {
    const found = getAllChatsMerged().find((x) => x.id === chatId);
    if (found) { c = found; state.conversations.unshift(c); }
  }
  if (c) {
    c.lastMessage = { id: msg.id, text: msg.text, sender: msg.sender, time: msg.timestamp, mediaType: msg.mediaType };
    if (chatId === state.activeChatId) {
      c.unread = 0;
      markChatReadLocal(chatId, Math.max(Date.now(), Number(msg.timestamp || 0)));
    } else if ((msg.sender || "").toLowerCase() !== (state.user?.username || "").toLowerCase()) {
      c.unread = (c.unread || 0) + 1;
    }
  }
  renderSidebar();
}

async function toggleReaction(chatId, msgId, emoji) {
  const msgs = state.messages[chatId] || [];
  const m = msgs.find((x) => x.id === msgId);
  const myU = (state.user?.username || "").toLowerCase();
  if (m) {
    m.reactions = m.reactions || {};
    const arr = new Set(m.reactions[emoji] || []);
    if (arr.has(myU)) arr.delete(myU); else arr.add(myU);
    if (arr.size) m.reactions[emoji] = Array.from(arr); else delete m.reactions[emoji];
    if (chatId === state.activeChatId) renderCurrentMessages(false);
  }
  const r = await api.reactMessage(chatId, msgId, emoji).catch(() => null);
  if (r?.reactions && m) { m.reactions = r.reactions; if (chatId === state.activeChatId) renderCurrentMessages(false); }
}

async function votePoll(chatId, msgId, optIdx) {
  const r = await api.votePoll(chatId, msgId, optIdx).catch(() => null);
  if (r?.poll) {
    const m = (state.messages[chatId] || []).find((x) => x.id === msgId);
    if (m) { m.poll = r.poll; renderCurrentMessages(false); }
  }
}

// High-Speed AS Drive-Grade Upload Queue
function renderUploadQueue() {
  const q = $("uploadQueue");
  if (!state.uploads.size) { q.classList.add("hidden"); q.innerHTML = ""; return; }
  q.classList.remove("hidden");
  q.innerHTML = Array.from(state.uploads.values()).map((u) => `<div class="uq-item">
    <div class="uq-top"><span class="uq-name">${esc(u.name)}</span><span class="uq-stat">${esc(u.label)}</span></div>
    <div class="uq-track"><div class="uq-fill" style="width:${Math.round(u.pct)}%"></div></div>
  </div>`).join("");
}

async function handleFilesUpload(fileList, extraMeta = {}) {
  if (!state.activeChatId || !fileList?.length) return;
  const chatId = state.activeChatId;
  for (const file of Array.from(fileList)) {
    const uid = `u_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    state.uploads.set(uid, { name: file.name, pct: 2, label: "Starting..." });
    renderUploadQueue();
    try {
      const up = await cadenceUploadFile(file, ({ pct, label }) => {
        state.uploads.set(uid, { name: file.name, pct, label });
        renderUploadQueue();
      });
      await sendPayload(chatId, {
        mediaUrl: up.mediaUrl,
        mediaType: extraMeta.forceType || up.mediaType,
        mediaMeta: { ...up.mediaMeta, ...(extraMeta.mediaMeta || {}) },
        duration: extraMeta.duration || null,
      });
    } catch (err) {
      toast(err.message || "Upload failed");
    } finally {
      state.uploads.delete(uid);
      renderUploadQueue();
    }
  }
}

// Right Inspector Panel (Info / Media / Files / Links / Pinned / Members)
function renderInspector() {
  const c = state.activeChat;
  if (!c) return;
  const msgs = state.messages[c.id] || [];
  const isGroup = c.type === "group" || c.type === "channel";
  const myU = (state.user?.username || "").toLowerCase();
  const isAdmin = isGroup && (c.owner === myU || (c.admins || []).includes(myU) || myU === "as");
  const pres = c.type === "direct" ? (state.presence[(c.handle || "").toLowerCase()] || {}) : null;

  $("infoHeadTitle").textContent = isGroup ? "Group Info" : "Contact Info";
  const media = msgs.filter((m) => (m.mediaType === "image" || m.mediaType === "video") && m.mediaUrl && !m.deletedForAll);
  const files = msgs.filter((m) => m.mediaType === "file" && m.mediaUrl && !m.deletedForAll);
  const links = msgs.filter((m) => /https?:\/\//.test(m.text || "") && !m.deletedForAll);
  const pins = msgs.filter((m) => m.pinned && !m.deletedForAll);
  const muted = (state.prefs.muted || []).includes(c.id);
  const pinnedChat = (state.prefs.pinned || []).includes(c.id);

  let tabBody = "";
  if (state.infoTab === "media") {
    tabBody = media.length
      ? `<div class="info-media-grid">${media.map((m) => `<div class="info-media-thumb" data-lb="${esc(m.mediaUrl)}" data-lt="${esc(m.mediaType)}">${m.mediaType === "video" ? `<video src="${esc(m.mediaUrl)}"></video>` : `<img src="${esc(m.mediaUrl)}" loading="lazy">`}</div>`).join("")}</div>`
      : `<div class="side-empty">No media</div>`;
  } else if (state.infoTab === "files") {
    tabBody = files.length
      ? `<div class="info-list">${files.map((m) => `<a class="msg-file-card" href="${esc(m.mediaUrl)}" target="_blank" download><div class="msg-file-icon">DOC</div><div class="msg-file-meta"><div class="msg-file-name">${esc(m.mediaMeta?.name || "File")}</div><div class="msg-file-size">${formatBytes(m.mediaMeta?.size || 0)}</div></div></a>`).join("")}</div>`
      : `<div class="side-empty">No files</div>`;
  } else if (state.infoTab === "links") {
    tabBody = links.length
      ? `<div class="info-list">${links.map((m) => { const u = (m.text.match(/https?:\/\/[^\s]+/) || [""])[0]; return `<a class="setting-row" href="${esc(u)}" target="_blank" rel="noopener"><span class="truncate" style="font-size:12.5px;color:var(--accent-hover);">${esc(u)}</span></a>`; }).join("")}</div>`
      : `<div class="side-empty">No links</div>`;
  } else if (state.infoTab === "pinned") {
    tabBody = pins.length
      ? `<div class="info-list">${pins.map((m) => `<button type="button" class="setting-row" data-ijump="${esc(m.id)}" style="width:100%;text-align:left;"><span class="truncate" style="font-size:12.5px;">${esc(m.text || `[${m.mediaType}]`)}</span></button>`).join("")}</div>`
      : `<div class="side-empty">No pinned</div>`;
  } else if (state.infoTab === "members" && isGroup) {
    const members = c.members || [];
    tabBody = `<div class="info-list">
      ${isAdmin ? `<button type="button" class="btn btn-ghost" id="infAddMem" style="height:34px;font-size:12.5px;">${ICONS.plus} Add member</button>` : ""}
      ${members.map((m) => {
        const isO = m === c.owner;
        const isA = (c.admins || []).includes(m);
        return `<div class="info-member-row">
          ${avatarHtml({ username: m }, 32, { dot: true })}
          <div class="info-member-meta">
            <div class="info-member-name" style="display:flex;align-items:center;gap:4px;">@${esc(m)}${m.toLowerCase() === "as" ? verifiedBadgeHtml(13) : ""}</div>
            <div class="info-member-role">${isO ? "Owner" : isA ? "Admin" : "Member"}</div>
          </div>
          ${isAdmin && !isO ? `<button type="button" class="btn-icon" data-rmmem="${esc(m)}" title="Remove">${ICONS.x}</button>` : ""}
        </div>`;
      }).join("")}
    </div>`;
  }

  const invUrl = isGroup && c.inviteCode ? buildInviteUrl(c.inviteCode) : "";
  $("infoScroll").innerHTML = `
    <div class="info-hero">
      ${avatarHtml({ ...c, ...(pres || {}) }, 76, { dot: c.type === "direct" })}
      <div class="info-name">${esc(c.name)}${isVerifiedEntity(c) ? verifiedBadgeHtml(17) : ""}</div>
      <div class="info-handle">${isGroup ? (c.type === "channel" ? "Channel" : "Group") : `@${esc(c.handle)}`}</div>
      ${pres?.statusText ? `<div class="info-status-pill">${esc(pres.statusEmoji || "")} ${esc(pres.statusText)}</div>` : ""}
      ${(c.bio || c.description) ? `<div class="info-bio">${esc(c.bio || c.description)}</div>` : ""}
      ${invUrl ? `<button type="button" class="setting-row" id="infInvLinkBox" style="width:100%;margin-top:4px;padding:7px 10px;gap:8px;" title="Copy invite link">
        ${ICONS.link}
        <span class="truncate" style="flex:1;font-family:var(--mono);font-size:11.5px;color:var(--accent-hover);text-align:left;">${esc(invUrl.replace(/^https?:\/\//, ""))}</span>
        ${ICONS.copy}
      </button>` : ""}
    </div>
    <div class="info-quick-grid">
      <button type="button" class="info-qbtn${muted ? " active" : ""}" id="infMute">${ICONS.mute}<span>${muted ? "Muted" : "Mute"}</span></button>
      <button type="button" class="info-qbtn${pinnedChat ? " active" : ""}" id="infPin">${ICONS.pin}<span>${pinnedChat ? "Pinned" : "Pin"}</span></button>
      ${isGroup
        ? `<button type="button" class="info-qbtn" id="infCopyInv">${ICONS.link}<span>Invite</span></button>`
        : `<button type="button" class="info-qbtn" id="infBlock">${ICONS.ban}<span>${c.isBlocked ? "Unblock" : "Block"}</span></button>`}
    </div>
    <div class="info-tabs">
      ${[["media","Media"],["files","Files"],["links","Links"],["pinned","Pins"],...(isGroup?[["members","Members"]]:[])].map(([id,lbl]) =>
        `<button type="button" class="info-tab${state.infoTab === id ? " active" : ""}" data-it="${id}">${lbl}</button>`
      ).join("")}
    </div>
    ${tabBody}
    ${isGroup && c.id !== "room_general" ? `<button type="button" class="btn btn-danger" id="infLeave" style="width:100%;">Leave Group</button>` : ""}
  `;

  $("infoScroll").querySelectorAll("[data-it]").forEach((b) => b.onclick = () => { state.infoTab = b.dataset.it; renderInspector(); });
  $("infoScroll").querySelectorAll("[data-lb]").forEach((b) => b.onclick = () => openLightbox(b.dataset.lb, b.dataset.lt, "media"));
  $("infoScroll").querySelectorAll("[data-ijump]").forEach((b) => b.onclick = () => { if (window.innerWidth <= 900) setMobileView("chat"); jumpToMessage(b.dataset.ijump); });
  $("infMute")?.addEventListener("click", async () => {
    const s = new Set(state.prefs.muted || []); s.has(c.id) ? s.delete(c.id) : s.add(c.id);
    state.prefs.muted = Array.from(s); renderSidebar(); renderInspector(); await api.updatePrefs({ muted: state.prefs.muted }).catch(() => {});
  });
  $("infPin")?.addEventListener("click", async () => {
    const s = new Set(state.prefs.pinned || []); s.has(c.id) ? s.delete(c.id) : s.add(c.id);
    state.prefs.pinned = Array.from(s); renderSidebar(); renderInspector(); await api.updatePrefs({ pinned: state.prefs.pinned }).catch(() => {});
  });
  const copyGroupInvite = async () => {
    if (!c.inviteCode) return toast("No invite link");
    const link = buildInviteUrl(c.inviteCode);
    const ok = await copyTextSafe(link);
    toast(ok ? "Invite link copied" : link);
  };
  $("infCopyInv")?.addEventListener("click", copyGroupInvite);
  $("infInvLinkBox")?.addEventListener("click", copyGroupInvite);
  $("infBlock")?.addEventListener("click", () => {
    const syncBlockFlag = (val) => {
      c.isBlocked = val;
      const inList = state.conversations.find((x) => x.id === c.id);
      if (inList) inList.isBlocked = val;
      updateChatHeader();
      renderInspector();
    };
    if (c.isBlocked) {
      openConfirmModal({
        title: `Unblock @${c.handle}?`,
        message: "They will be able to send you messages again.",
        confirmLabel: "Unblock",
        danger: false,
        onConfirm: async () => {
          try {
            await api.unblockUser(c.handle);
            syncBlockFlag(false);
            toast(`@${c.handle} unblocked`);
          } catch (err) {
            openAlertModal({ title: "Unblock Failed", message: err.message });
          }
        },
      });
      return;
    }
    if (isOwnerEntity(c)) {
      openAlertModal({
        title: "Cannot Block Owner",
        message: `@${c.handle || "as"} is the owner and cannot be blocked.`,
      });
      return;
    }
    openConfirmModal({
      title: `Block @${c.handle}?`,
      message: "Blocked contacts will no longer be able to send you messages.",
      confirmLabel: "Block",
      danger: true,
      onConfirm: async () => {
        try {
          await api.blockUser(c.handle);
          syncBlockFlag(true);
          toast(`@${c.handle} blocked`);
        } catch (err) {
          openAlertModal({
            title: err.status === 403 ? "Cannot Block Owner" : "Block Failed",
            message: err.message,
          });
        }
      },
    });
  });
  $("infAddMem")?.addEventListener("click", () => openNewChatModal(async (usr) => {
    const res = await api.groupMember({ groupId: c.id, op: "add", target: usr.username }).catch(() => null);
    if (res?.group) { Object.assign(c, res.group); renderInspector(); toast(`Added @${usr.username}`); }
  }, () => {}));
  $("infoScroll").querySelectorAll("[data-rmmem]").forEach((b) => b.onclick = async () => {
    const res = await api.groupMember({ groupId: c.id, op: "remove", target: b.dataset.rmmem }).catch(() => null);
    if (res?.group) { Object.assign(c, res.group); renderInspector(); toast("Removed"); }
  });
  $("infLeave")?.addEventListener("click", async () => {
    await api.leaveGroup(c.id).catch(() => {});
    state.groups = state.groups.filter((g) => g.id !== c.id);
    state.activeChatId = null; state.activeChat = null; state.infoOpen = false;
    $("cadenceApp").classList.remove("info-open");
    $("activeChatView").classList.add("hidden"); $("emptyStage").classList.remove("hidden");
    setMobileView("list"); renderSidebar(); toast("Left group");
  });
}

// Handle Real-Time WebSocket Events
function handleLiveEvent(ev) {
  if (!ev?.type) return;
  if (ev.type === "message:new" && ev.message) {
    const cid = ev.chatId || ev.message.chatId;
    if (!state.messages[cid]) state.messages[cid] = [];
    if (state.messages[cid].some((m) => m.id === ev.message.id)) return;
    state.messages[cid].push(ev.message);
    saveChatMsgsCache(cid, state.messages[cid]);
    updateConvoPreview(cid, ev.message);
    if (cid === state.activeChatId) {
      if (!state.messages[cid].some((m) => m._streaming)) renderCurrentMessages(false);
      markChatReadLocal(cid, Date.now());
      live.send({ type: "message:read", chatId: cid });
      api.markRead(cid).catch(() => {});
    }
    if ((ev.message.sender || "").toLowerCase() !== (state.user?.username || "").toLowerCase()) {
      playChime("in");
      showBrowserNotif(ev.message.senderName || ev.message.sender, ev.message.text || `[${ev.message.mediaType || "media"}]`);
    }
  } else if (ev.type === "message:ack" && ev.clientId && ev.message) {
    const list = state.messages[ev.message.chatId] || [];
    const idx = list.findIndex((m) => m.id === ev.clientId);
    if (idx >= 0) { list[idx] = { ...ev.message, _pending: false }; if (ev.message.chatId === state.activeChatId) renderCurrentMessages(false); }
  } else if (ev.type === "message:edit") {
    const m = (state.messages[ev.chatId] || []).find((x) => x.id === ev.messageId);
    if (m) { m.text = ev.text; m.editedAt = ev.editedAt; if (ev.chatId === state.activeChatId) renderCurrentMessages(false); }
  } else if (ev.type === "message:delete") {
    const m = (state.messages[ev.chatId] || []).find((x) => x.id === ev.messageId);
    if (m) {
      if (ev.forAll) { m.deletedForAll = true; m.text = ""; m.mediaUrl = null; }
      else m.deletedFor = [...(m.deletedFor || []), (state.user?.username || "").toLowerCase()];
      if (ev.chatId === state.activeChatId) renderCurrentMessages(false);
    }
  } else if (ev.type === "message:react") {
    const m = (state.messages[ev.chatId] || []).find((x) => x.id === ev.messageId);
    if (m) { m.reactions = ev.reactions; if (ev.chatId === state.activeChatId) renderCurrentMessages(false); }
  } else if (ev.type === "message:pin") {
    const m = (state.messages[ev.chatId] || []).find((x) => x.id === ev.messageId);
    if (m) { m.pinned = ev.pinned; if (ev.chatId === state.activeChatId) { updateChatHeader(); renderCurrentMessages(false); } }
  } else if (ev.type === "poll:vote") {
    const m = (state.messages[ev.chatId] || []).find((x) => x.id === ev.messageId);
    if (m) { m.poll = ev.poll; if (ev.chatId === state.activeChatId) renderCurrentMessages(false); }
  } else if (ev.type === "message:read") {
    const list = state.messages[ev.chatId] || [];
    for (const m of list) {
      if ((m.sender || "").toLowerCase() === (state.user?.username || "").toLowerCase()) m.status = "read";
    }
    if (ev.chatId === state.activeChatId) renderCurrentMessages(false);
  } else if (ev.type === "typing") {
    if (!state.typing[ev.chatId]) state.typing[ev.chatId] = new Set();
    if (ev.isTyping) state.typing[ev.chatId].add(ev.username); else state.typing[ev.chatId].delete(ev.username);
    renderSidebar();
    if (ev.chatId === state.activeChatId) { updateChatHeader(); $("typingRow").classList.toggle("hidden", state.typing[ev.chatId].size === 0); }
  } else if (ev.type === "presence:update" && ev.presence) {
    state.presence[ev.presence.username] = ev.presence;
    renderSidebar();
    if (state.activeChat?.type === "direct") updateChatHeader();
  } else if (ev.type === "group:update" && ev.group) {
    const idx = state.groups.findIndex((g) => g.id === ev.group.id);
    if (idx >= 0) state.groups[idx] = ev.group; else state.groups.unshift(ev.group);
    renderSidebar();
  } else if (ev.type === "status:new" && ev.statusItem) {
    if (!state.statuses.some((s) => s.id === ev.statusItem.id)) state.statuses.unshift(ev.statusItem);
    renderStatusStrip();
  } else if (ev.type === "status:delete") {
    state.statuses = state.statuses.filter((s) => s.id !== ev.statusId);
    renderStatusStrip();
  }
}

function hydrateFromCache() {
  const uKey = (state.user?.username || "").toLowerCase();
  const cConvos = cacheGet(`convos:${uKey}`, null);
  const cGroups = cacheGet(`groups:${uKey}`, null);
  const cStatuses = cacheGet("statuses", null);
  const cPrefs = cacheGet(`prefs:${uKey}`, null);
  const cUsers = cacheGet("users", null);
  if (Array.isArray(cConvos)) state.conversations = clampUnreadList(sanitizeConvos(cConvos));
  if (Array.isArray(cGroups)) state.groups = cGroups;
  if (Array.isArray(cStatuses)) state.statuses = cStatuses;
  if (cPrefs && typeof cPrefs === "object") state.prefs = cPrefs;
  if (Array.isArray(cUsers)) state.users = cUsers;
  renderStatusStrip();
  renderSidebar();
}

async function refreshWorkspace() {
  const uKey = (state.user?.username || "").toLowerCase();
  const [cRes, gRes, sRes, pRes, uRes] = await Promise.allSettled([
    api.getConversations(), api.getGroups(), api.getStatuses(), api.getPrefs(), api.searchUsers(""),
  ]);
  if (pRes.status === "fulfilled" && pRes.value.prefs) {
    state.prefs = pRes.value.prefs;
    cacheSet(`prefs:${uKey}`, state.prefs);
    if (pRes.value.prefs.readAt && typeof pRes.value.prefs.readAt === "object") {
      for (const [k, v] of Object.entries(pRes.value.prefs.readAt)) {
        state.localReadAt[k] = Math.max(Number(state.localReadAt[k] || 0), Number(v || 0));
      }
      try { localStorage.setItem("cadence_read_at_v1", JSON.stringify(state.localReadAt)); } catch {}
    }
  }
  if (cRes.status === "fulfilled" && Array.isArray(cRes.value.conversations)) {
    state.conversations = clampUnreadList(sanitizeConvos(cRes.value.conversations));
    cacheSet(`convos:${uKey}`, state.conversations);
  }
  if (gRes.status === "fulfilled" && Array.isArray(gRes.value.groups)) {
    state.groups = gRes.value.groups;
    cacheSet(`groups:${uKey}`, state.groups);
  }
  if (sRes.status === "fulfilled" && Array.isArray(sRes.value.statuses)) {
    state.statuses = sRes.value.statuses;
    cacheSet("statuses", state.statuses);
  }
  if (uRes.status === "fulfilled" && Array.isArray(uRes.value.users)) {
    state.users = uRes.value.users;
    cacheSet("users", state.users);
  }
  renderStatusStrip();
  renderSidebar();
}

function startBackgroundLoops() {
  clearInterval(pollTimer);
  clearInterval(presenceTimer);

  // Seamless HTTP fallback poll when WebSocket isn't active
  pollTimer = setInterval(async () => {
    if (!state.user || state.wsConnected) return;
    if (state.activeChatId) {
      const list = state.messages[state.activeChatId] || [];
      const since = list.length ? Math.max(...list.map((m) => m.timestamp || 0)) : 0;
      const r = await api.sync(state.activeChatId, since).catch(() => null);
      if (Array.isArray(r?.newMessages) && r.newMessages.length) {
        const merged = mergeMessageLists(list, r.newMessages);
        const added = merged.length > list.length;
        state.messages[state.activeChatId] = merged;
        saveChatMsgsCache(state.activeChatId, merged);
        if (added && !merged.some((m) => m._thinking || m._streaming)) {
          renderCurrentMessages(false);
          playChime("in");
        }
      }
    }
    const cRes = await api.getConversations().catch(() => null);
    if (Array.isArray(cRes?.conversations)) {
      const uKey = (state.user?.username || "").toLowerCase();
      state.conversations = clampUnreadList(sanitizeConvos(cRes.conversations));
      cacheSet(`convos:${uKey}`, state.conversations);
      renderSidebar();
    }
  }, 3500);

  presenceTimer = setInterval(async () => {
    if (!state.user) return;
    api.heartbeat(state.user.statusMode || "online").catch(() => {});
    const handles = state.conversations.filter((c) => c.type === "direct").map((c) => c.handle).filter(Boolean);
    if (handles.length) {
      const pr = await api.getPresence(handles).catch(() => null);
      if (pr?.presence) { Object.assign(state.presence, pr.presence); renderSidebar(); if (state.activeChat?.type === "direct") updateChatHeader(); }
    }
  }, 20000);
}

async function handlePendingInviteJoin() {
  if (!pendingJoinCode || !state.user) return;
  const code = pendingJoinCode;
  pendingJoinCode = "";
  try {
    const cleanUrl = `${window.location.pathname}${window.location.hash || ""}`;
    window.history.replaceState({}, "", cleanUrl);
  } catch {}
  try {
    const res = await api.joinGroup(code);
    if (res.group) {
      const idx = state.groups.findIndex((g) => g.id === res.group.id);
      if (idx >= 0) state.groups[idx] = res.group; else state.groups.unshift(res.group);
      renderSidebar();
      await openChat({ ...res.group, handle: res.group.id, pfp: res.group.avatar });
      toast(`Joined ${res.group.name}`);
    }
  } catch (err) {
    openAlertModal({ title: "Invite Link", message: err.message || "Invalid or expired group invite link." });
  }
}

function enterApp() {
  $("authOverlay").classList.add("hidden");
  $("cadenceApp").classList.remove("hidden");
  applyAppearance(state.settings);
  updateProfileSlots();
  // Cache-first 0ms boot! Show cached UI instantly, then sync silently from server.
  hydrateFromCache();
  refreshWorkspace().then(() => handlePendingInviteJoin());
  live.connect();
  startBackgroundLoops();
}

function logout() {
  live.disconnect();
  clearInterval(pollTimer); clearInterval(presenceTimer);
  clearUserCache();
  saveAuth(null, null);
  state.conversations = []; state.messages = {}; state.activeChatId = null; state.activeChat = null;
  $("cadenceApp").classList.add("hidden");
  $("authOverlay").classList.remove("hidden");
}

function bindUI() {
  // VisualViewport height fix so mobile soft keyboard never hides composer
  if (window.visualViewport) {
    const syncVh = () => document.documentElement.style.setProperty("--app-h", `${window.visualViewport.height}px`);
    syncVh();
    window.visualViewport.addEventListener("resize", syncVh);
  }

  // Auth Tabs & Form
  let authMode = "login";
  document.querySelectorAll("[data-auth-tab]").forEach((t) => {
    t.onclick = () => {
      authMode = t.dataset.authTab;
      document.querySelectorAll("[data-auth-tab]").forEach((x) => x.classList.toggle("active", x === t));
      $("authNameWrap").classList.toggle("hidden", authMode === "login");
      $("authSubmitBtn").textContent = authMode === "login" ? "Sign In" : "Create Account";
      $("authErr").classList.add("hidden");
    };
  });
  $("authForm").onsubmit = async (e) => {
    e.preventDefault();
    const errEl = $("authErr"); errEl.classList.add("hidden");
    const u = $("authUsername").value.trim();
    const p = $("authPassword").value;
    const dn = $("authDisplayName").value.trim();
    try {
      const res = authMode === "login" ? await api.login(u, p) : await api.register(u, p, dn || u);
      if (res.user && res.token) { saveAuth(res.user, res.token); enterApp(); }
    } catch (err) {
      errEl.textContent = err.message; errEl.classList.remove("hidden");
    }
  };

  // Nav Tabs (Desktop Rail & Mobile Bottom Bar)
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.onclick = () => {
      const nav = btn.dataset.nav;
      if (nav === "saved") {
        const saved = getAllChatsMerged().find((c) => c.type === "saved");
        if (saved) openChat(saved);
        return;
      }
      if (nav === "tunsa") {
        document.querySelectorAll("[data-nav]").forEach((x) => x.classList.toggle("active", x.dataset.nav === "tunsa"));
        const aiId = `ai_tunsa_${(state.user?.username || "user").toLowerCase()}`;
        const existing = getAllChatsMerged().find((c) => c.id === aiId || c.type === "ai");
        openChat(existing || { id: aiId, type: "ai", handle: "tunsa", name: "TUNSA AI", pfp: "/icons/tunsa-ai.svg", verified: true, unread: 0, lastMessage: null });
        return;
      }
      state.navTab = nav;
      document.querySelectorAll("[data-nav]").forEach((x) => x.classList.toggle("active", x.dataset.nav === nav));
      $("filterChips").classList.toggle("hidden", nav === "status" || nav === "starred");
      setMobileView("list");
      renderSidebar();
    };
  });

  // Filter Chips
  document.querySelectorAll("[data-filter]").forEach((c) => {
    c.onclick = () => {
      state.filter = c.dataset.filter;
      document.querySelectorAll("[data-filter]").forEach((x) => x.classList.toggle("active", x === c));
      renderSidebar();
    };
  });

  $("sideSearchInput").oninput = (e) => { state.searchQuery = e.target.value; renderSidebar(); };

  const openNC = () => openNewChatModal(
    (usr) => openChat({ id: dmId(state.user.username, usr.username), type: "direct", handle: usr.username, name: usr.displayName || usr.username, pfp: usr.pfp, bio: usr.bio, role: usr.role, verified: Boolean(usr.verified), unread: 0 }),
    (grp) => { state.groups.unshift(grp); renderSidebar(); openChat({ ...grp, handle: grp.id, pfp: grp.avatar }); }
  );
  const openCG = () => openCreateGroupModal((grp) => {
    state.groups.unshift(grp); renderSidebar(); openChat({ ...grp, handle: grp.id, pfp: grp.avatar });
  });
  const openProf = () => openProfileModal((u) => { saveAuth(u, state.token); updateProfileSlots(); renderStatusStrip(); });
  const openSet = () => openSettingsModal(applyAppearance, logout, openProf);

  $("newChatBtn").onclick = openNC;
  $("emptyNewChatBtn").onclick = openNC;
  $("newGroupBtn").onclick = openCG;
  $("emptyNewGroupBtn").onclick = openCG;
  $("railProfileBtn").onclick = openProf;
  $("mobProfileTab").onclick = openSet;
  $("railSettingsBtn").onclick = openSet;
  $("sideSettingsBtn").onclick = openSet;

  const openCmd = () => openCommandPalette({
    openChat, newChat: openNC, newGroup: openCG,
    openSaved: () => { const s = getAllChatsMerged().find((c) => c.type === "saved"); if (s) openChat(s); },
    openProfile: openProf, openSettings: openSet,
  });
  $("railCmdBtn").onclick = openCmd;

  // Header & Inspector Controls
  $("mobileBackBtn").onclick = () => setMobileView("list");
  $("infoBackBtn").onclick = () => setMobileView("chat");
  const toggleInfo = () => {
    if (window.innerWidth <= 900) {
      renderInspector();
      setMobileView("info");
    } else {
      state.infoOpen = !state.infoOpen;
      $("cadenceApp").classList.toggle("info-open", state.infoOpen);
      if (state.infoOpen) renderInspector();
    }
  };
  $("chatInfoBtn").onclick = toggleInfo;
  $("chatHeadProfile").onclick = toggleInfo;
  $("infoCloseBtn").onclick = () => { state.infoOpen = false; $("cadenceApp").classList.remove("info-open"); setMobileView("chat"); };

  // In-Chat Search
  const syncSearch = () => {
    state.chatSearchQuery = $("chatSearchInput").value;
    renderCurrentMessages(false);
    const marks = Array.from($("messagesInner").querySelectorAll("mark.hl"));
    state.searchMatches = marks;
    $("chatSearchCount").textContent = marks.length ? `${Math.min(state.searchCursor + 1, marks.length)}/${marks.length}` : "";
    if (marks[state.searchCursor]) marks[state.searchCursor].scrollIntoView({ behavior: "smooth", block: "center" });
  };
  $("chatSearchBtn").onclick = () => { $("chatSearchBar").classList.toggle("hidden"); if (!$("chatSearchBar").classList.contains("hidden")) $("chatSearchInput").focus(); };
  $("chatSearchClose").onclick = () => { $("chatSearchBar").classList.add("hidden"); $("chatSearchInput").value = ""; state.chatSearchQuery = ""; renderCurrentMessages(false); };
  $("chatSearchInput").oninput = () => { state.searchCursor = 0; syncSearch(); };
  $("chatSearchNext").onclick = () => { if (!state.searchMatches.length) return; state.searchCursor = (state.searchCursor + 1) % state.searchMatches.length; syncSearch(); };
  $("chatSearchPrev").onclick = () => { if (!state.searchMatches.length) return; state.searchCursor = (state.searchCursor - 1 + state.searchMatches.length) % state.searchMatches.length; syncSearch(); };

  // Composer Controls + @tunsa Mention Autocomplete
  const inp = $("composerInput");
  const mentionPop = $("mentionPop");
  const hideMentions = () => mentionPop?.classList.add("hidden");
  const syncMentions = () => {
    if (!mentionPop) return;
    const val = inp.value;
    const pos = inp.selectionStart ?? val.length;
    const before = val.slice(0, pos);
    const match = before.match(/(^|\s)@([a-zA-Z0-9._-]{0,20})$/);
    if (!match) return hideMentions();
    const q = match[2].toLowerCase();
    const candidates = [
      { handle: "tunsa", name: "TUNSA AI", pfp: "/icons/tunsa-ai.svg", isAi: true, verified: true },
      ...(state.users || []).slice(0, 6).map((u) => ({ handle: u.username, name: u.displayName || u.username, pfp: u.pfp, verified: Boolean(u.verified) })),
    ].filter((x) => !q || x.handle.toLowerCase().includes(q) || x.name.toLowerCase().includes(q));
    if (!candidates.length) return hideMentions();
    mentionPop.classList.remove("hidden");
    mentionPop.innerHTML = candidates.slice(0, 5).map((u) =>
      `<button type="button" class="mention-item" data-mh="${esc(u.handle)}">
        ${avatarHtml({ username: u.handle, displayName: u.name, pfp: u.pfp }, 28)}
        <span style="font-weight:600;display:flex;align-items:center;gap:5px;flex:1;">${esc(u.name)}${u.verified ? verifiedBadgeHtml(13) : ""}${u.isAi ? `<span class="ai-tag-pill">ASCloud</span>` : ""}</span>
        <span style="font-family:var(--mono);font-size:11px;color:var(--text-mute);">@${esc(u.handle)}</span>
      </button>`
    ).join("");
    mentionPop.querySelectorAll("[data-mh]").forEach((b) => {
      b.onclick = () => {
        const replaced = before.replace(/@([a-zA-Z0-9._-]{0,20})$/, `@${b.dataset.mh} `);
        inp.value = replaced + val.slice(pos);
        inp.selectionStart = inp.selectionEnd = replaced.length;
        hideMentions();
        syncSendBtn();
        inp.focus();
      };
    });
  };
  inp.oninput = () => {
    inp.style.height = "auto";
    inp.style.height = `${Math.min(140, inp.scrollHeight)}px`;
    syncSendBtn();
    syncMentions();
    saveDraft(state.activeChatId, inp.value);
    if (state.activeChatId && !typingSent) {
      typingSent = true;
      live.send({ type: "typing", chatId: state.activeChatId, isTyping: true });
    }
    clearTimeout(typingTimeout);
    typingTimeout = setTimeout(() => {
      typingSent = false;
      if (state.activeChatId) live.send({ type: "typing", chatId: state.activeChatId, isTyping: false });
    }, 2200);
  };
  inp.onkeydown = (e) => {
    if (e.key === "Escape") hideMentions();
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); hideMentions(); handleSend(); }
    if (e.key === "ArrowUp" && !inp.value && state.activeChatId) {
      const myU = (state.user?.username || "").toLowerCase();
      const mine = (state.messages[state.activeChatId] || []).filter((m) => (m.sender || "").toLowerCase() === myU && m.text && !m.deletedForAll);
      if (mine.length) {
        const last = mine[mine.length - 1];
        state.editingMsg = last; inp.value = last.text; syncComposerCtx(); syncSendBtn();
      }
    }
  };
  $("sendBtn").onclick = handleSend;
  $("composerCtxClose").onclick = () => { state.replyTo = null; state.editingMsg = null; syncComposerCtx(); };
  $("blockedUnblockBtn").onclick = () => {
    const ch = state.activeChat;
    if (!ch?.handle) return;
    openConfirmModal({
      title: `Unblock @${ch.handle}?`,
      message: "They will be able to send you messages again.",
      confirmLabel: "Unblock",
      danger: false,
      onConfirm: async () => {
        await api.unblockUser(ch.handle);
        ch.isBlocked = false;
        const inList = state.conversations.find((x) => x.id === ch.id);
        if (inList) inList.isBlocked = false;
        updateChatHeader();
        if (state.infoOpen) renderInspector();
        toast(`@${ch.handle} unblocked`);
      },
    });
  };

  $("attachBtn").onclick = () => $("mediaInput").click();
  $("mediaInput").onchange = (e) => { handleFilesUpload(e.target.files); e.target.value = ""; };
  $("pollBtn").onclick = () => {
    if (!state.activeChatId) return;
    openPollModal((poll) => sendPayload(state.activeChatId, { poll }));
  };
  $("emojiBtn").onclick = (e) => {
    openEmojiPicker(e.currentTarget.getBoundingClientRect(), (em) => {
      inp.value += em; inp.dispatchEvent(new Event("input")); inp.focus();
    });
  };

  // Voice Note Recording
  $("micBtn").onclick = async () => {
    try {
      $("composerBar").classList.add("hidden");
      $("recBar").classList.remove("hidden");
      $("recWave").innerHTML = "";
      await recorder.start((sec, samples) => {
        $("recTimer").textContent = formatDur(sec);
        $("recWave").innerHTML = samples.slice(-26).map((v) => `<span style="height:${Math.max(4, Math.round(v * 20))}px"></span>`).join("");
      });
    } catch {
      $("recBar").classList.add("hidden");
      $("composerBar").classList.remove("hidden");
      toast("Mic permission denied");
    }
  };
  $("recCancelBtn").onclick = () => {
    recorder.cancel();
    $("recBar").classList.add("hidden");
    $("composerBar").classList.remove("hidden");
  };
  $("recSendBtn").onclick = async () => {
    const out = await recorder.stop();
    $("recBar").classList.add("hidden");
    $("composerBar").classList.remove("hidden");
    if (out?.file) {
      handleFilesUpload([out.file], { forceType: "audio", duration: out.duration, mediaMeta: { duration: out.duration, waveform: out.waveform } });
    }
  };

  // Scroll FAB
  const sc = $("chatScroll");
  sc.onscroll = () => {
    const away = sc.scrollHeight - sc.scrollTop - sc.clientHeight > 180;
    $("scrollFab").classList.toggle("hidden", !away);
  };
  $("scrollFab").onclick = () => { sc.scrollTop = sc.scrollHeight; };

  // Global Drag & Drop + Clipboard Screenshot Paste
  let dragDepth = 0;
  window.addEventListener("dragenter", (e) => { if (e.dataTransfer?.types?.includes("Files")) { dragDepth++; $("dropOverlay").classList.remove("hidden"); } });
  window.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; $("dropOverlay").classList.add("hidden"); } });
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => {
    e.preventDefault(); dragDepth = 0; $("dropOverlay").classList.add("hidden");
    if (e.dataTransfer?.files?.length && state.activeChatId) handleFilesUpload(e.dataTransfer.files);
  });
  window.addEventListener("paste", (e) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (files.length && state.activeChatId) { e.preventDefault(); handleFilesUpload(files); }
  });

  // Global Keyboard Shortcuts
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); openCmd(); }
    if (e.key === "Escape") { document.getElementById("popoverRoot").innerHTML = ""; document.getElementById("modalRoot").innerHTML = ""; }
  });
}

async function boot() {
  hydrateIcons(document);
  bindUI();
  const saved = loadSavedAuth();
  if (saved.user && saved.token) {
    state.user = saved.user; state.token = saved.token;
    enterApp();
    // Background session verification
    api.verifySession().then((r) => {
      if (r.user) { saveAuth(r.user, state.token); updateProfileSlots(); }
    }).catch((err) => {
      if (err.status === 401) logout();
    });
  } else {
    $("authOverlay").classList.remove("hidden");
  }
}

boot();
