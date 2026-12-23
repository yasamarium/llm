// cadence/js/ui-modals.js — Modals, Sheets, Group Wizard, Profile/Status, Stories, Poll, Emoji, Cmd+K, Lightbox
import { state, ICONS, esc, avatarHtml, formatLastSeen, toast, saveUiSettings, isVerifiedEntity, verifiedBadgeHtml, extractInviteCode, copyTextSafe } from "./state.js";
import { api } from "./api.js";
import { compressAvatar, cadenceUploadFile } from "./media.js";

const EMOJI_CATS = {
  "😀": ["😀","😃","😄","😁","😆","😅","😂","🤣","😊","😇","🙂","🙃","😉","😌","😍","🥰","😘","😋","😎","🤓","🧐","🤩","🥳","😏","😒","😔","😢","😭","😤","😡","🤯","😱","😳","🥺","🤔","🤫","🤗","🫡","😴","🤤","🤑","🤡","💀","👻"],
  "👍": ["👍","👎","👏","🙌","👐","🤝","🙏","✌️","🤞","🤟","🤘","🤙","👌","🤌","💪","🔥","⚡","✨","💯","❤️","🧡","💛","💚","💙","💜","🖤","🤍","💔","💖","💘","🎉","🎊","🚀","🌟","💎","🏆","🎯","🎵","🎧","☕","🍕","🍔","🎮","📱"],
};

const STORY_BGS = [
  "linear-gradient(135deg,#0f172a,#312e81)",
  "linear-gradient(135deg,#1e1b4b,#701a75)",
  "linear-gradient(135deg,#064e3b,#0e7490)",
  "linear-gradient(135deg,#7f1d1d,#9a3412)",
  "linear-gradient(135deg,#18181b,#3f3f46)",
  "linear-gradient(135deg,#0a84ff,#5e6ad2)",
];

const ACCENTS = [
  { id: "ember", hex: "#e06a46" },
  { id: "brass", hex: "#c99248" },
  { id: "sage", hex: "#539e79" },
  { id: "cobalt", hex: "#4c82c9" },
  { id: "plum", hex: "#a66cc2" },
  { id: "ink", hex: "#e8e1d7" },
];

export function closeModal() {
  document.getElementById("modalRoot").innerHTML = "";
}
export function closePopovers() {
  document.getElementById("popoverRoot").innerHTML = "";
}

function openModal(html, onBind) {
  const root = document.getElementById("modalRoot");
  root.innerHTML = `<div class="modal-backdrop" id="activeBackdrop">${html}</div>`;
  root.querySelector("#activeBackdrop").addEventListener("click", (e) => {
    if (e.target.id === "activeBackdrop") closeModal();
  });
  root.querySelectorAll("[data-close-modal]").forEach((b) => b.onclick = closeModal);
  onBind?.(root);
}

export function openConfirmModal({ title = "Confirm", message = "", confirmLabel = "Confirm", danger = false, onConfirm }) {
  openModal(`<div class="modal-card" style="max-width:360px;">
    <div class="modal-head"><span class="modal-title">${esc(title)}</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body" style="padding:18px 18px 8px;">
      <p style="font-size:13.5px;color:var(--text-dim);line-height:1.5;">${esc(message)}</p>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn ${danger ? "btn-danger" : "btn-accent"}" id="cfmOkBtn">${esc(confirmLabel)}</button>
    </div>
  </div>`, (root) => {
    root.querySelector("#cfmOkBtn").onclick = async () => {
      const btn = root.querySelector("#cfmOkBtn");
      btn.disabled = true;
      try { await onConfirm?.(); } finally { closeModal(); }
    };
  });
}

export function openAlertModal({ title = "Notice", message = "", okLabel = "OK" }) {
  openModal(`<div class="modal-card" style="max-width:360px;">
    <div class="modal-head"><span class="modal-title">${esc(title)}</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body" style="padding:18px 18px 8px;">
      <p style="font-size:13.5px;color:var(--text-dim);line-height:1.5;">${esc(message)}</p>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-primary" data-close-modal>${esc(okLabel)}</button>
    </div>
  </div>`);
}

// 0. TempMail Live Inbox Popup Window (auto-poll + sandboxed reader + OTP one-click copy)
let activeTmTimer = null;
export function openTempMailModal({ address, inboxToken }) {
  if (activeTmTimer) { clearInterval(activeTmTimer); activeTmTimer = null; }
  let curAddr = String(address || "");
  let curTok = String(inboxToken || "");
  let messages = [];
  let selected = null;
  let loading = true;

  openModal(`<div class="modal-card tm-modal-card" id="tmModalMarker">
    <div class="modal-head">
      <div style="display:flex;align-items:center;gap:8px;min-width:0;">
        <span style="color:var(--accent-hover);display:flex;">${ICONS.mail}</span>
        <span class="modal-title">TempMail Inbox</span>
      </div>
      <div style="display:flex;align-items:center;gap:4px;">
        <button type="button" class="btn-icon" id="tmRefreshBtn" title="Refresh inbox">${ICONS.refresh}</button>
        <button type="button" class="btn-icon" data-close-modal title="Close">${ICONS.x}</button>
      </div>
    </div>
    <div class="tm-addr-bar">
      <code class="tm-addr-code truncate" id="tmAddrText">${esc(curAddr)}</code>
      <button type="button" class="agent-mini-btn" id="tmCopyAddrBtn">${ICONS.copy}<span>Copy</span></button>
      <button type="button" class="agent-mini-btn" id="tmNewAddrBtn">New</button>
    </div>
    <div class="tm-status-bar">
      <span class="tm-live-dot"></span>
      <span id="tmStatusText">Checking inbox...</span>
      <span class="tm-auto-lbl">Auto 8s</span>
    </div>
    <div class="modal-body tm-body" id="tmBody"></div>
  </div>`, (root) => {
    const alive = () => document.getElementById("tmModalMarker") === root.querySelector("#tmModalMarker");
    const stopPoll = () => { if (activeTmTimer) { clearInterval(activeTmTimer); activeTmTimer = null; } };
    root.querySelector("#activeBackdrop").addEventListener("click", (e) => { if (e.target.id === "activeBackdrop") stopPoll(); });
    root.querySelectorAll("[data-close-modal]").forEach((b) => b.addEventListener("click", stopPoll));

    const bodyEl = root.querySelector("#tmBody");
    const statusEl = root.querySelector("#tmStatusText");
    const addrEl = root.querySelector("#tmAddrText");
    const refreshBtn = root.querySelector("#tmRefreshBtn");

    const buildSafeSrcdoc = (rawHtml, fallbackText) => {
      const inner = rawHtml && /<[a-z][\s\S]*>/i.test(rawHtml)
        ? rawHtml
        : `<pre style="white-space:pre-wrap;font-family:system-ui,sans-serif;font-size:13.5px;line-height:1.55;margin:0;">${esc(fallbackText || rawHtml || "")}</pre>`;
      return `<!doctype html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:0;padding:14px;background:#faf8f5;color:#1b1917;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:13.5px;line-height:1.55;word-break:break-word;overflow-wrap:anywhere;}pre{white-space:pre-wrap!important;word-break:break-word!important;overflow-wrap:anywhere!important;margin:0;font-family:inherit;}img{max-width:100%;height:auto;}a{color:#b84c29;}</style></head><body>${inner}</body></html>`;
    };

    const renderView = () => {
      if (!alive()) return stopPoll();
      if (selected) {
        const otpBlock = selected.otp
          ? `<div class="tm-otp-banner">
              <div><div class="tm-otp-lbl">DETECTED CODE</div><code class="tm-otp-code">${esc(selected.otp)}</code></div>
              <button type="button" class="agent-open-btn" id="tmCopyOtpBtn">Copy Code</button>
            </div>`
          : "";
        bodyEl.innerHTML = `
          <div class="tm-reader-top">
            <button type="button" class="agent-mini-btn" id="tmBackBtn">${ICONS.back}<span>Inbox</span></button>
            <span class="tm-date">${esc(selected.date || "")}</span>
          </div>
          <div class="tm-reader-subj">${esc(selected.subject || "(No subject)")}</div>
          <div class="tm-reader-from">From <strong>${esc(selected.from || "unknown")}</strong></div>
          ${otpBlock}
          <iframe class="tm-iframe" sandbox="" referrerpolicy="no-referrer" id="tmMailFrame" title="Email content"></iframe>
        `;
        bodyEl.querySelector("#tmBackBtn").onclick = () => { selected = null; renderView(); };
        bodyEl.querySelector("#tmCopyOtpBtn")?.addEventListener("click", () => {
          copyTextSafe(selected.otp).then((ok) => toast(ok ? `Copied ${selected.otp}` : "Copy failed"));
        });
        const frame = bodyEl.querySelector("#tmMailFrame");
        frame.srcdoc = buildSafeSrcdoc(selected.htmlBody, selected.textBody);
        return;
      }

      if (loading && !messages.length) {
        bodyEl.innerHTML = `<div class="tm-empty">Fetching messages…</div>`;
        return;
      }
      if (!messages.length) {
        bodyEl.innerHTML = `<div class="tm-empty">No emails yet.<br><span>Send an OTP or signup mail to ${esc(curAddr)}</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="tm-list">${messages.map((m) => `
        <button type="button" class="tm-row${m.read ? "" : " unread"}" data-tm-id="${esc(m.id)}">
          <div class="tm-row-top">
            <span class="tm-from truncate">${m.read ? "" : `<span class="tm-unread-dot"></span>`}${esc(m.from || "unknown")}</span>
            <span class="tm-date">${esc(m.date || "")}</span>
          </div>
          <div class="tm-subj truncate">${esc(m.subject || "(No subject)")}</div>
          <div class="tm-exc-row">
            <span class="tm-exc truncate">${esc(m.excerpt || "")}</span>
            ${m.otp ? `<span class="tm-otp-pill" data-copy-otp="${esc(m.otp)}">OTP ${esc(m.otp)}</span>` : ""}
          </div>
        </button>
      `).join("")}</div>`;

      bodyEl.querySelectorAll("[data-copy-otp]").forEach((pill) => {
        pill.onclick = (e) => {
          e.stopPropagation();
          copyTextSafe(pill.dataset.copyOtp).then((ok) => toast(ok ? `Copied ${pill.dataset.copyOtp}` : "Copy failed"));
        };
      });
      bodyEl.querySelectorAll("[data-tm-id]").forEach((row) => {
        row.onclick = async () => {
          const id = row.dataset.tmId;
          const cachedMsg = messages.find((x) => String(x.id) === String(id)) || null;
          // Open reader immediately using cached body/excerpt (0ms!), then hydrate full body from server!
          if (cachedMsg) {
            selected = {
              id: cachedMsg.id,
              from: cachedMsg.from,
              to: curAddr,
              subject: cachedMsg.subject,
              date: cachedMsg.date,
              htmlBody: cachedMsg.htmlBody || cachedMsg.excerpt || "",
              textBody: cachedMsg.textBody || cachedMsg.excerpt || "",
              otp: cachedMsg.otp || null,
            };
            renderView();
          }
          statusEl.textContent = "Loading full email…";
          try {
            const res = await api.tempMailMessage(curTok, id);
            if (!alive()) return;
            if (res?.message && (res.message.htmlBody || res.message.textBody)) {
              selected = res.message;
              if (cachedMsg) Object.assign(cachedMsg, { htmlBody: res.message.htmlBody, textBody: res.message.textBody, otp: res.message.otp });
              renderView();
            }
            statusEl.textContent = `${messages.length} ${messages.length === 1 ? "message" : "messages"} · live`;
          } catch (err) {
            if (!alive()) return;
            statusEl.textContent = cachedMsg ? "Showing preview · tap refresh to retry" : (err.message || "Failed to load email");
            if (!cachedMsg) toast(err.message || "Failed to open email");
          }
        };
      });
    };

    const loadInbox = async (silent = false) => {
      if (!alive()) return stopPoll();
      if (!silent) { loading = true; refreshBtn.classList.add("spinning"); statusEl.textContent = "Refreshing…"; }
      try {
        const res = await api.tempMailInbox(curTok);
        if (!alive()) return;
        messages = Array.isArray(res.messages) ? res.messages : [];
        loading = false;
        statusEl.textContent = `${messages.length} ${messages.length === 1 ? "message" : "messages"} · live`;
        if (!selected) renderView();
      } catch (err) {
        loading = false;
        if (alive()) statusEl.textContent = err.message || "Inbox error";
      } finally {
        refreshBtn.classList.remove("spinning");
      }
    };

    root.querySelector("#tmCopyAddrBtn").onclick = () => copyTextSafe(curAddr).then((ok) => toast(ok ? "Email copied" : "Copy failed"));
    refreshBtn.onclick = () => { selected = null; loadInbox(false); };
    root.querySelector("#tmNewAddrBtn").onclick = async () => {
      const btn = root.querySelector("#tmNewAddrBtn");
      btn.disabled = true; btn.textContent = "…";
      try {
        const res = await api.tempMailCreate();
        if (!alive()) return;
        curAddr = res.address; curTok = res.inboxToken;
        addrEl.textContent = curAddr;
        messages = []; selected = null;
        toast("New inbox created");
        await loadInbox(false);
      } catch (err) {
        toast(err.message || "Failed to create inbox");
      } finally {
        btn.disabled = false; btn.textContent = "New";
      }
    };

    renderView();
    loadInbox(false);
    activeTmTimer = setInterval(() => loadInbox(true), 8000);
  });
}

// 1. Profile & Live Status Editor
export function openProfileModal(onSaved) {
  const u = state.user || {};
  let nextPfp = u.pfp;
  let nextMode = u.statusMode || "online";
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">Profile</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <div class="pfp-edit-row">
        <div id="pmPfpPrev">${avatarHtml({ ...u, pfp: nextPfp }, 64)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <input type="file" id="pmPfpFile" accept="image/*" class="hidden">
          <button type="button" class="btn btn-ghost" id="pmPfpBtn" style="height:34px;">Photo</button>
          <button type="button" class="btn btn-ghost" id="pmPfpRm" style="height:34px;">Remove</button>
        </div>
      </div>
      <div><label class="field-label">Display Name</label><input id="pmName" class="field-input" value="${esc(u.displayName || u.username)}" maxlength="48"></div>
      <div><label class="field-label">Bio</label><textarea id="pmBio" class="field-area" maxlength="180" placeholder="Short bio">${esc(u.bio || "")}</textarea></div>
      <div>
        <label class="field-label">Presence</label>
        <div class="status-modes">
          ${[["online", "Online", "var(--green)"], ["away", "Away", "var(--amber)"], ["busy", "Busy", "var(--red)"], ["invisible", "Hidden", "var(--text-mute)"]].map(([id, lbl, col]) =>
            `<button type="button" class="sm-pill${nextMode === id ? " active" : ""}" data-sm="${id}"><span class="sm-dot" style="background:${col}"></span>${lbl}</button>`
          ).join("")}
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <div style="width:74px;"><label class="field-label">Emoji</label><input id="pmStEmoji" class="field-input" style="text-align:center;" value="${esc(u.statusEmoji || "")}" maxlength="4" placeholder="⚡"></div>
        <div style="flex:1;"><label class="field-label">Status</label><input id="pmStText" class="field-input" value="${esc(u.statusText || "")}" maxlength="80" placeholder="What's up"></div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn btn-accent" id="pmSaveBtn">Save</button>
    </div>
  </div>`, (root) => {
    const refreshPrev = () => { root.querySelector("#pmPfpPrev").innerHTML = avatarHtml({ ...u, pfp: nextPfp }, 64); };
    root.querySelector("#pmPfpBtn").onclick = () => root.querySelector("#pmPfpFile").click();
    root.querySelector("#pmPfpRm").onclick = () => { nextPfp = null; refreshPrev(); };
    root.querySelector("#pmPfpFile").onchange = async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      nextPfp = await compressAvatar(f, 320);
      refreshPrev();
    };
    root.querySelectorAll("[data-sm]").forEach((b) => {
      b.onclick = () => {
        nextMode = b.dataset.sm;
        root.querySelectorAll("[data-sm]").forEach((x) => x.classList.toggle("active", x.dataset.sm === nextMode));
      };
    });
    root.querySelector("#pmSaveBtn").onclick = async () => {
      const payload = {
        displayName: root.querySelector("#pmName").value.trim() || u.username,
        bio: root.querySelector("#pmBio").value.trim(),
        pfp: nextPfp === null ? "remove" : nextPfp,
        statusMode: nextMode,
        statusEmoji: root.querySelector("#pmStEmoji").value.trim(),
        statusText: root.querySelector("#pmStText").value.trim(),
      };
      try {
        const res = await api.updateProfile(payload);
        if (res.user) { onSaved?.(res.user); toast("Profile saved"); closeModal(); }
      } catch (err) { toast(err.message); }
    };
  });
}

// 2. New Chat Modal
export function openNewChatModal(onSelectUser, onJoinInvite) {
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">New Chat</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <input id="ncSearch" class="field-input" placeholder="Search @username" autocomplete="off">
      <div id="ncList" style="display:flex;flex-direction:column;gap:3px;max-height:300px;overflow-y:auto;"></div>
      <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;gap:8px;">
        <input id="ncInvite" class="field-input" placeholder="Group invite code" style="height:36px;">
        <button type="button" class="btn btn-ghost" id="ncJoinBtn" style="height:36px;">Join</button>
      </div>
    </div>
  </div>`, (root) => {
    const list = root.querySelector("#ncList");
    const render = async (q = "") => {
      const res = await api.searchUsers(q).catch(() => ({ users: state.users }));
      const users = res.users || [];
      if (!users.length) { list.innerHTML = `<div class="side-empty">No users</div>`; return; }
      list.innerHTML = users.map((u) => `<button type="button" class="user-pick-row" data-u="${esc(u.username)}">
        ${avatarHtml(u, 36, { dot: true })}
        <div style="min-width:0;flex:1;">
          <div style="font-weight:600;display:flex;align-items:center;gap:5px;">${esc(u.displayName || u.username)}${isVerifiedEntity(u) ? verifiedBadgeHtml(14) : ""}</div>
          <div style="font-size:12px;color:var(--text-mute);">@${esc(u.username)}</div>
        </div>
      </button>`).join("");
      list.querySelectorAll("[data-u]").forEach((b) => {
        b.onclick = () => {
          const usr = users.find((x) => x.username === b.dataset.u);
          closeModal();
          if (usr) onSelectUser(usr);
        };
      });
    };
    render("");
    root.querySelector("#ncSearch").oninput = (e) => render(e.target.value);
    root.querySelector("#ncJoinBtn").onclick = async () => {
      const code = extractInviteCode(root.querySelector("#ncInvite").value);
      if (!code) return toast("Enter invite link or code");
      try {
        const res = await api.joinGroup(code);
        if (res.group) { closeModal(); onJoinInvite(res.group); toast(`Joined ${res.group.name}`); }
      } catch (err) { toast(err.message); }
    };
  });
}

// 3. Create Group Wizard
export function openCreateGroupModal(onCreated) {
  let avatar = null;
  let isPublic = false;
  let type = "group";
  const picked = new Set();

  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">New Group</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <div class="pfp-edit-row">
        <div id="cgAvPrev">${avatarHtml({ name: "G" }, 56)}</div>
        <div style="flex:1;display:flex;flex-direction:column;gap:8px;">
          <input type="file" id="cgAvFile" accept="image/*" class="hidden">
          <input id="cgName" class="field-input" placeholder="Group name" maxlength="64">
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-ghost" id="cgAvBtn" style="height:30px;font-size:12px;">Avatar</button>
            <button type="button" class="sm-pill active" id="cgTypeGrp" style="height:30px;padding:0 10px;">Group</button>
            <button type="button" class="sm-pill" id="cgTypeCh" style="height:30px;padding:0 10px;">Channel</button>
          </div>
        </div>
      </div>
      <input id="cgDesc" class="field-input" placeholder="Description" maxlength="200">
      <div class="setting-row">
        <span class="setting-label">Public</span>
        <button type="button" class="switch" id="cgPubSw"></button>
      </div>
      <div>
        <label class="field-label">Members</label>
        <div id="cgPicked" class="chip-list" style="margin-bottom:6px;"></div>
        <input id="cgSearch" class="field-input" placeholder="Search users" style="height:36px;">
        <div id="cgUsers" style="max-height:170px;overflow-y:auto;margin-top:6px;"></div>
      </div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn btn-accent" id="cgCreateBtn">Create</button>
    </div>
  </div>`, (root) => {
    const syncAv = () => { root.querySelector("#cgAvPrev").innerHTML = avatarHtml({ name: root.querySelector("#cgName").value || "G", avatar }, 56); };
    root.querySelector("#cgName").oninput = syncAv;
    root.querySelector("#cgAvBtn").onclick = () => root.querySelector("#cgAvFile").click();
    root.querySelector("#cgAvFile").onchange = async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      avatar = await compressAvatar(f, 320); syncAv();
    };
    root.querySelector("#cgTypeGrp").onclick = () => {
      type = "group";
      root.querySelector("#cgTypeGrp").classList.add("active");
      root.querySelector("#cgTypeCh").classList.remove("active");
    };
    root.querySelector("#cgTypeCh").onclick = () => {
      type = "channel";
      root.querySelector("#cgTypeCh").classList.add("active");
      root.querySelector("#cgTypeGrp").classList.remove("active");
    };
    root.querySelector("#cgPubSw").onclick = (e) => { isPublic = !isPublic; e.currentTarget.classList.toggle("on", isPublic); };

    const syncPicked = () => {
      root.querySelector("#cgPicked").innerHTML = Array.from(picked).map((un) =>
        `<span class="sel-chip">@${esc(un)} <button type="button" data-rm="${esc(un)}">&times;</button></span>`
      ).join("");
      root.querySelectorAll("[data-rm]").forEach((b) => {
        b.onclick = () => { picked.delete(b.dataset.rm); syncPicked(); renderUsers(root.querySelector("#cgSearch").value); };
      });
    };

    const renderUsers = async (q = "") => {
      const res = await api.searchUsers(q).catch(() => ({ users: state.users }));
      const users = res.users || [];
      root.querySelector("#cgUsers").innerHTML = users.map((u) => {
        const isOn = picked.has(u.username.toLowerCase());
        return `<button type="button" class="user-pick-row${isOn ? " picked" : ""}" data-pu="${esc(u.username.toLowerCase())}">
          ${avatarHtml(u, 32)}
          <span style="flex:1;font-weight:600;font-size:13px;">${esc(u.displayName || u.username)}</span>
          <span style="font-size:12px;color:var(--text-mute);">${isOn ? "Added" : "+"}</span>
        </button>`;
      }).join("");
      root.querySelectorAll("[data-pu]").forEach((b) => {
        b.onclick = () => {
          const u = b.dataset.pu;
          if (picked.has(u)) picked.delete(u); else picked.add(u);
          syncPicked(); renderUsers(q);
        };
      });
    };
    renderUsers("");
    root.querySelector("#cgSearch").oninput = (e) => renderUsers(e.target.value);

    root.querySelector("#cgCreateBtn").onclick = async () => {
      const name = root.querySelector("#cgName").value.trim();
      if (!name) return toast("Enter group name");
      try {
        const res = await api.createGroup({
          name, type, description: root.querySelector("#cgDesc").value.trim(),
          avatar, isPublic, members: Array.from(picked),
        });
        if (res.group) { closeModal(); onCreated(res.group); toast("Group created"); }
      } catch (err) { toast(err.message); }
    };
  });
}

// 4. Poll Creator
export function openPollModal(onCreate) {
  let multi = false;
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">New Poll</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <input id="plQ" class="field-input" placeholder="Question" maxlength="160">
      <div id="plOpts" style="display:flex;flex-direction:column;gap:8px;">
        <input class="field-input pl-opt" placeholder="Option 1" maxlength="80">
        <input class="field-input pl-opt" placeholder="Option 2" maxlength="80">
      </div>
      <button type="button" class="btn btn-ghost" id="plAdd" style="height:34px;align-self:flex-start;">${ICONS.plus} Option</button>
      <div class="setting-row"><span class="setting-label">Multiple answers</span><button type="button" class="switch" id="plMulti"></button></div>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn btn-accent" id="plSend">Send Poll</button>
    </div>
  </div>`, (root) => {
    root.querySelector("#plAdd").onclick = () => {
      const opts = root.querySelector("#plOpts");
      if (opts.children.length >= 8) return;
      const inp = document.createElement("input");
      inp.className = "field-input pl-opt";
      inp.placeholder = `Option ${opts.children.length + 1}`;
      opts.appendChild(inp);
    };
    root.querySelector("#plMulti").onclick = (e) => { multi = !multi; e.currentTarget.classList.toggle("on", multi); };
    root.querySelector("#plSend").onclick = () => {
      const q = root.querySelector("#plQ").value.trim();
      const options = Array.from(root.querySelectorAll(".pl-opt")).map((i) => i.value.trim()).filter(Boolean);
      if (!q || options.length < 2) return toast("Add question & 2+ options");
      closeModal();
      onCreate({ question: q, multi, options: options.map((text) => ({ text, votes: [] })) });
    };
  });
}

// 5. Status / Story Composer & Viewer
export function openStatusComposer(onPosted) {
  let bg = STORY_BGS[0];
  let file = null;
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">New Status</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <div id="scPrev" style="height:170px;border-radius:16px;background:${bg};display:flex;align-items:center;justify-content:center;padding:18px;text-align:center;font-size:20px;font-weight:700;overflow:hidden;">Preview</div>
      <div style="display:flex;gap:8px;justify-content:center;">
        ${STORY_BGS.map((g, i) => `<button type="button" data-bg="${i}" style="width:28px;height:28px;border-radius:50%;background:${g};border:2px solid ${i === 0 ? "#fff" : "transparent"};"></button>`).join("")}
      </div>
      <input id="scText" class="field-input" placeholder="Caption or status" maxlength="200">
      <input type="file" id="scFile" accept="image/*,video/*" class="hidden">
      <button type="button" class="btn btn-ghost" id="scPickMedia" style="height:36px;">${ICONS.upload} Photo / Video</button>
    </div>
    <div class="modal-foot">
      <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
      <button type="button" class="btn btn-accent" id="scPost">Post</button>
    </div>
  </div>`, (root) => {
    const prev = root.querySelector("#scPrev");
    root.querySelector("#scText").oninput = (e) => { if (!file) prev.textContent = e.target.value || "Preview"; };
    root.querySelectorAll("[data-bg]").forEach((b) => {
      b.onclick = () => {
        bg = STORY_BGS[Number(b.dataset.bg)];
        if (!file) prev.style.background = bg;
        root.querySelectorAll("[data-bg]").forEach((x) => x.style.borderColor = x === b ? "#fff" : "transparent");
      };
    });
    root.querySelector("#scPickMedia").onclick = () => root.querySelector("#scFile").click();
    root.querySelector("#scFile").onchange = (e) => {
      file = e.target.files?.[0] || null;
      if (file) {
        const u = URL.createObjectURL(file);
        prev.innerHTML = file.type.startsWith("video/")
          ? `<video src="${u}" muted playsinline style="max-height:100%;max-width:100%;border-radius:10px;"></video>`
          : `<img src="${u}" style="max-height:100%;max-width:100%;object-fit:contain;border-radius:10px;">`;
      }
    };
    root.querySelector("#scPost").onclick = async () => {
      const btn = root.querySelector("#scPost");
      const text = root.querySelector("#scText").value.trim();
      if (!file && !text) return toast("Add text or media");
      btn.disabled = true; btn.textContent = "Posting...";
      try {
        let mediaUrl = null, type = "text";
        if (file) {
          const up = await cadenceUploadFile(file);
          mediaUrl = up.mediaUrl; type = up.mediaType;
        }
        const res = await api.postStatus({ type, text, bg, mediaUrl });
        if (res.statusItem) { onPosted(res.statusItem); closeModal(); toast("Status posted"); }
      } catch (err) { toast(err.message); btn.disabled = false; btn.textContent = "Post"; }
    };
  });
}

export function openStoryViewer(items, startIdx = 0, onDeleted) {
  let idx = startIdx;
  let timer = null;
  const root = document.getElementById("popoverRoot");

  const render = () => {
    clearTimeout(timer);
    const s = items[idx];
    if (!s) { root.innerHTML = ""; return; }
    api.viewStatus(s.id).catch(() => {});
    const isMine = (s.username || "").toLowerCase() === (state.user?.username || "").toLowerCase();
    root.innerHTML = `<div class="story-viewer" id="svBg">
      <div class="story-frame" style="background:${s.mediaUrl ? "#000" : esc(s.bg)}">
        <div class="story-bars">${items.map((_, i) => `<div class="story-bar"><div class="story-bar-fill" style="width:${i < idx ? "100%" : i === idx ? "0%" : "0%"}"></div></div>`).join("")}</div>
        <div class="story-top">
          <div style="display:flex;align-items:center;gap:8px;">
            ${avatarHtml({ username: s.username, displayName: s.displayName, pfp: s.pfp }, 34)}
            <div>
              <div style="font-weight:700;font-size:13px;">${esc(s.displayName || s.username)}</div>
              <div style="font-size:11px;opacity:0.75;">${formatLastSeen(s.createdAt, false)}</div>
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            ${isMine ? `<button type="button" class="btn-icon" id="svDel">${ICONS.trash}</button>` : ""}
            <button type="button" class="btn-icon" id="svClose">${ICONS.x}</button>
          </div>
        </div>
        ${s.mediaUrl ? (s.type === "video"
          ? `<video class="story-media-el" src="${esc(s.mediaUrl)}" autoplay playsinline controls></video>`
          : `<img class="story-media-el" src="${esc(s.mediaUrl)}" alt="">`) : ""}
        ${s.text ? `<div class="story-text-main" style="position:relative;z-index:3;${s.mediaUrl ? "margin-top:auto;font-size:16px;background:rgba(0,0,0,0.55);padding:8px 14px;border-radius:12px;" : ""}">${esc(s.text)}</div>` : ""}
      </div>
    </div>`;

    const fill = root.querySelectorAll(".story-bar-fill")[idx];
    if (fill) {
      fill.style.transition = "width 5.2s linear";
      requestAnimationFrame(() => { fill.style.width = "100%"; });
    }
    root.querySelector("#svClose").onclick = () => { clearTimeout(timer); root.innerHTML = ""; };
    root.querySelector("#svDel")?.addEventListener("click", async () => {
      await api.deleteStatus(s.id).catch(() => {});
      onDeleted?.(s.id);
      clearTimeout(timer); root.innerHTML = "";
    });
    root.querySelector("#svBg").onclick = (e) => {
      if (e.target.closest("#svClose,#svDel,video")) return;
      if (e.clientX < window.innerWidth * 0.35 && idx > 0) idx--;
      else if (idx < items.length - 1) idx++;
      else { clearTimeout(timer); root.innerHTML = ""; return; }
      render();
    };
    timer = setTimeout(() => {
      if (idx < items.length - 1) { idx++; render(); } else { root.innerHTML = ""; }
    }, 5300);
  };
  render();
}

// 6. Fullscreen Lightbox
export function openLightbox(url, type, name = "media") {
  let zoom = 1;
  const root = document.getElementById("popoverRoot");
  root.innerHTML = `<div class="lightbox">
    <div class="lb-top">
      <span class="truncate" style="font-weight:600;font-size:13.5px;max-width:60%;">${esc(name)}</span>
      <div style="display:flex;gap:6px;">
        ${type === "image" ? `<button type="button" class="btn-icon" id="lbZoom" title="Zoom">+</button>` : ""}
        <a class="btn-icon" href="${esc(url)}" download="${esc(name)}" target="_blank" rel="noopener" title="Download">${ICONS.download}</a>
        <button type="button" class="btn-icon" id="lbClose">${ICONS.x}</button>
      </div>
    </div>
    <div class="lb-stage" id="lbStage">
      ${type === "video" ? `<video src="${esc(url)}" controls autoplay></video>` : `<img id="lbImg" src="${esc(url)}" alt="">`}
    </div>
  </div>`;
  root.querySelector("#lbClose").onclick = closePopovers;
  root.querySelector("#lbStage").onclick = (e) => { if (e.target.id === "lbStage") closePopovers(); };
  root.querySelector("#lbZoom")?.addEventListener("click", () => {
    zoom = zoom === 1 ? 2 : 1;
    const img = root.querySelector("#lbImg");
    if (img) img.style.transform = `scale(${zoom})`;
  });
}

// 7. Emoji Picker Popover
export function openEmojiPicker(anchorRect, onPick) {
  const root = document.getElementById("popoverRoot");
  const catKeys = Object.keys(EMOJI_CATS);
  let activeCat = catKeys[0];
  const left = Math.min(window.innerWidth - 314, Math.max(10, anchorRect.left));
  const top = Math.max(10, anchorRect.top - 348);

  const render = () => {
    root.innerHTML = `<div class="emoji-pop" style="left:${left}px;top:${top}px;">
      <div class="emoji-cats">${catKeys.map((k) => `<button type="button" class="emoji-cat-btn${k === activeCat ? " active" : ""}" data-ec="${k}">${k}</button>`).join("")}</div>
      <div class="emoji-grid">${EMOJI_CATS[activeCat].map((em) => `<button type="button" class="emoji-cell" data-em="${em}">${em}</button>`).join("")}</div>
    </div>`;
    root.querySelectorAll("[data-ec]").forEach((b) => b.onclick = () => { activeCat = b.dataset.ec; render(); });
    root.querySelectorAll("[data-em]").forEach((b) => b.onclick = () => { onPick(b.dataset.em); closePopovers(); });
  };
  render();
  setTimeout(() => {
    const close = (e) => { if (!e.target.closest(".emoji-pop")) { closePopovers(); document.removeEventListener("click", close); } };
    document.addEventListener("click", close);
  }, 10);
}

// 8. Message Context Menu / Mobile Action Sheet
export function openMessageMenu(msg, rect, isMine, handlers) {
  const root = document.getElementById("popoverRoot");
  const x = Math.min(window.innerWidth - 208, Math.max(10, rect.left));
  const y = Math.min(window.innerHeight - 330, Math.max(10, rect.top));
  const isStarred = (state.prefs.starred || []).some((s) => s.id === msg.id);

  root.innerHTML = `<div class="ctx-menu" style="left:${x}px;top:${y}px;">
    <div class="ctx-react-row">${["👍","❤️","😂","😮","😢","🔥"].map((e) => `<button type="button" class="ctx-react-btn" data-rx="${e}">${e}</button>`).join("")}</div>
    <button type="button" class="ctx-item" data-op="reply">${ICONS.reply}<span>Reply</span></button>
    ${msg.text ? `<button type="button" class="ctx-item" data-op="copy">${ICONS.copy}<span>Copy</span></button>` : ""}
    <button type="button" class="ctx-item" data-op="forward">${ICONS.forward}<span>Forward</span></button>
    <button type="button" class="ctx-item" data-op="pin">${ICONS.pin}<span>${msg.pinned ? "Unpin" : "Pin"}</span></button>
    <button type="button" class="ctx-item" data-op="star">${ICONS.star}<span>${isStarred ? "Unstar" : "Star"}</span></button>
    ${isMine && msg.text && !msg.poll ? `<button type="button" class="ctx-item" data-op="edit">${ICONS.edit}<span>Edit</span></button>` : ""}
    <button type="button" class="ctx-item danger" data-op="delMe">${ICONS.trash}<span>Delete for me</span></button>
    ${isMine || state.user?.role === "owner" ? `<button type="button" class="ctx-item danger" data-op="delAll">${ICONS.trash}<span>Delete for all</span></button>` : ""}
  </div>`;

  root.querySelectorAll("[data-rx]").forEach((b) => b.onclick = () => { handlers.onReact(msg.id, b.dataset.rx); closePopovers(); });
  root.querySelectorAll("[data-op]").forEach((b) => b.onclick = () => { handlers[b.dataset.op]?.(msg); closePopovers(); });
  setTimeout(() => {
    const close = (e) => { if (!e.target.closest(".ctx-menu")) { closePopovers(); document.removeEventListener("click", close); } };
    document.addEventListener("click", close);
  }, 10);
}

// 9. Forward Message Picker
export function openForwardModal(msg, onSend) {
  const chats = state.conversations || [];
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">Forward to</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body" style="gap:4px;">
      ${chats.map((c) => `<button type="button" class="user-pick-row" data-fc="${esc(c.id)}">
        ${avatarHtml(c, 34)}
        <span style="font-weight:600;font-size:13.5px;">${esc(c.name)}</span>
      </button>`).join("")}
    </div>
  </div>`, (root) => {
    root.querySelectorAll("[data-fc]").forEach((b) => {
      b.onclick = () => {
        const c = chats.find((x) => x.id === b.dataset.fc);
        closeModal();
        if (c) onSend(c, msg);
      };
    });
  });
}

// 10. Command Palette (Ctrl/Cmd+K)
export function openCommandPalette(actions) {
  openModal(`<div class="modal-card" style="max-width:480px;">
    <div style="padding:12px 14px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:8px;">
      ${ICONS.search}
      <input id="cmdInp" style="flex:1;font-size:14px;" placeholder="Jump to chat, group, or action" autocomplete="off">
    </div>
    <div id="cmdList" class="modal-body" style="padding:8px;gap:2px;max-height:360px;"></div>
  </div>`, (root) => {
    const inp = root.querySelector("#cmdInp");
    const list = root.querySelector("#cmdList");
    const allItems = [
      ...state.conversations.map((c) => ({ label: c.name, sub: c.type === "direct" ? `@${c.handle}` : c.type, icon: avatarHtml(c, 28), verified: isVerifiedEntity(c), run: () => actions.openChat(c) })),
      { label: "New Chat", sub: "Action", icon: ICONS.compose, run: actions.newChat },
      { label: "New Group", sub: "Action", icon: ICONS.groupPlus, run: actions.newGroup },
      { label: "Saved Messages", sub: "Personal", icon: ICONS.bookmark, run: actions.openSaved },
      { label: "Profile & Status", sub: "Account", icon: ICONS.user, run: actions.openProfile },
      { label: "Settings", sub: "Preferences", icon: ICONS.settings, run: actions.openSettings },
    ];
    const render = (q = "") => {
      const lq = q.toLowerCase().trim();
      const matched = allItems.filter((i) => !lq || i.label.toLowerCase().includes(lq) || (i.sub || "").toLowerCase().includes(lq));
      list.innerHTML = matched.map((it, idx) => `<button type="button" class="cmd-item" data-ci="${idx}">
        <span style="width:28px;display:flex;align-items:center;justify-content:center;">${it.icon}</span>
        <span style="flex:1;font-weight:600;font-size:13.5px;display:flex;align-items:center;gap:5px;">${esc(it.label)}${it.verified ? verifiedBadgeHtml(13) : ""}</span>
        <span style="font-size:11px;color:var(--text-mute);">${esc(it.sub)}</span>
      </button>`).join("");
      list.querySelectorAll("[data-ci]").forEach((b) => {
        b.onclick = () => { closeModal(); matched[Number(b.dataset.ci)].run(); };
      });
    };
    render("");
    inp.focus();
    inp.oninput = (e) => render(e.target.value);
  });
}

// 11. Settings Modal
export function openSettingsModal(onApply, onLogout, onEditProfile) {
  const s = state.settings;
  openModal(`<div class="modal-card">
    <div class="modal-head"><span class="modal-title">Settings</span><button class="btn-icon" data-close-modal>${ICONS.x}</button></div>
    <div class="modal-body">
      <button type="button" class="setting-row" id="stEditProf" style="width:100%;">
        <div style="display:flex;align-items:center;gap:10px;">
          ${avatarHtml(state.user, 40, { dot: true })}
          <div style="text-align:left;">
            <div style="font-weight:700;font-size:14px;display:flex;align-items:center;gap:5px;">${esc(state.user?.displayName || state.user?.username)}${isVerifiedEntity(state.user) ? verifiedBadgeHtml(15) : ""}</div>
            <div style="font-size:12px;color:var(--text-mute);">@${esc(state.user?.username || "")}</div>
          </div>
        </div>
        <span style="color:var(--text-mute);font-size:12px;">Edit</span>
      </button>

      <div>
        <label class="field-label">Accent</label>
        <div class="accent-grid">${ACCENTS.map((a) => `<button type="button" class="accent-swatch${s.accent === a.id ? " active" : ""}" data-ac="${a.id}" style="background:${a.hex};"></button>`).join("")}</div>
      </div>

      <div>
        <label class="field-label">Wallpaper</label>
        <div class="status-modes" style="grid-template-columns:repeat(4,1fr);">
          ${[["dots","Dots"],["grid","Grid"],["glow","Glow"],["none","Pure"]].map(([id,lbl]) =>
            `<button type="button" class="sm-pill${s.wallpaper === id ? " active" : ""}" data-wp="${id}">${lbl}</button>`
          ).join("")}
        </div>
      </div>

      <div class="setting-row"><span class="setting-label">Compact bubbles</span><button type="button" class="switch${s.density === "compact" ? " on" : ""}" id="stDense"></button></div>
      <div class="setting-row"><span class="setting-label">Sound chimes</span><button type="button" class="switch${s.sound ? " on" : ""}" id="stSound"></button></div>
      <div class="setting-row"><span class="setting-label">Notifications</span><button type="button" class="switch${s.notifications ? " on" : ""}" id="stNotif"></button></div>

      <div id="stBlockWrap"></div>

      <button type="button" class="btn btn-danger" id="stLogout" style="width:100%;">Sign Out</button>
    </div>
  </div>`, (root) => {
    const sync = () => { saveUiSettings(s); onApply(s); };
    root.querySelector("#stEditProf").onclick = () => { closeModal(); onEditProfile(); };
    root.querySelectorAll("[data-ac]").forEach((b) => b.onclick = () => {
      s.accent = b.dataset.ac;
      root.querySelectorAll("[data-ac]").forEach((x) => x.classList.toggle("active", x === b));
      sync();
    });
    root.querySelectorAll("[data-wp]").forEach((b) => b.onclick = () => {
      s.wallpaper = b.dataset.wp;
      root.querySelectorAll("[data-wp]").forEach((x) => x.classList.toggle("active", x === b));
      sync();
    });
    root.querySelector("#stDense").onclick = (e) => {
      s.density = s.density === "compact" ? "comfortable" : "compact";
      e.currentTarget.classList.toggle("on", s.density === "compact");
      sync();
    };
    root.querySelector("#stSound").onclick = (e) => {
      s.sound = !s.sound; e.currentTarget.classList.toggle("on", s.sound); sync();
    };
    root.querySelector("#stNotif").onclick = async (e) => {
      if (!s.notifications && "Notification" in window) {
        const perm = await Notification.requestPermission();
        s.notifications = perm === "granted";
      } else s.notifications = false;
      e.currentTarget.classList.toggle("on", s.notifications);
      sync();
    };
    api.getBlocklist().then((r) => {
      const list = r.blockedUsers || [];
      if (!list.length) return;
      const bw = root.querySelector("#stBlockWrap");
      bw.innerHTML = `<label class="field-label">Blocked</label>` + list.map((b) =>
        `<div class="setting-row" style="margin-bottom:4px;"><span>@${esc(b.username)}</span><button type="button" class="btn btn-ghost" data-unblk="${esc(b.username)}" style="height:28px;font-size:12px;">Unblock</button></div>`
      ).join("");
      bw.querySelectorAll("[data-unblk]").forEach((btn) => btn.onclick = async () => {
        await api.unblockUser(btn.dataset.unblk).catch(() => {});
        btn.closest(".setting-row").remove();
        toast("Unblocked");
      });
    }).catch(() => {});
    root.querySelector("#stLogout").onclick = () => { closeModal(); onLogout(); };
  });
}
