// cadence/js/api.js — Cadence Edge API + Live WebSocket Relay Client (w/ Automatic HTTP Fallback)
import { state } from "./state.js";

async function req(action, { method = "GET", params = {}, body = null } = {}) {
  const qs = new URLSearchParams({ action, ...params });
  const headers = {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const opts = { method, headers };
  if (body !== null && method !== "GET") {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify({ ...body, token: state.token || body.token });
  }
  const r = await fetch(`/api/msg?${qs.toString()}`, opts);
  const d = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 202) {
    throw Object.assign(new Error(d.error || `HTTP ${r.status}`), { status: r.status, data: d });
  }
  return d;
}

export const api = {
  config: (fresh = false) => req("cadence_config", { params: fresh ? { fresh: "1" } : {} }),
  login: (username, password) => req("login", { method: "POST", body: { username, password } }),
  register: (username, password, displayName) => req("register", { method: "POST", body: { username, password, displayName } }),
  verifySession: () => req("verify_session", { params: { token: state.token || "" } }),
  updateProfile: (payload) => req("update_profile", { method: "POST", body: payload }),
  heartbeat: (statusMode) => req("heartbeat", { method: "POST", body: { username: state.user?.username, statusMode } }),
  getPresence: (users = []) => req("get_presence", { params: { users: users.join(",") } }),
  searchUsers: (q = "") => req("search_users", { params: { q, exclude: state.user?.username || "" } }),
  getUser: (username) => req("get_user", { params: { username, viewer: state.user?.username || "" } }),
  blockUser: (targetUser) => req("block_user", { method: "POST", body: { username: state.user?.username, targetUser } }),
  unblockUser: (targetUser) => req("unblock_user", { method: "POST", body: { username: state.user?.username, targetUser } }),
  getBlocklist: () => req("get_blocklist", { params: { username: state.user?.username || "" } }),

  getConversations: () => req("get_conversations", { params: { username: state.user?.username || "" } }),
  getMessages: (chatId) => req("get_messages", { params: { chatId } }),
  sendMessage: (payload) => req("send_message", { method: "POST", body: payload }),
  editMessage: (chatId, messageId, text) => req("edit_message", { method: "POST", body: { chatId, messageId, username: state.user?.username, text } }),
  deleteMessage: (chatId, messageId, forAll = false) => req("delete_message", { method: "POST", body: { chatId, messageId, username: state.user?.username, forAll } }),
  reactMessage: (chatId, messageId, emoji) => req("react_message", { method: "POST", body: { chatId, messageId, username: state.user?.username, emoji } }),
  pinMessage: (chatId, messageId, pinned) => req("pin_message", { method: "POST", body: { chatId, messageId, pinned } }),
  votePoll: (chatId, messageId, optionIndex) => req("vote_poll", { method: "POST", body: { chatId, messageId, optionIndex, username: state.user?.username } }),
  markRead: (chatId) => req("mark_read", { method: "POST", body: { chatId, username: state.user?.username } }),
  sync: (chatId, since = 0) => req("sync", { params: { username: state.user?.username || "", chatId: chatId || "", since: String(since) } }),

  getGroups: () => req("get_groups", { params: { username: state.user?.username || "" } }),
  createGroup: (payload) => req("create_group", { method: "POST", body: { ...payload, owner: state.user?.username } }),
  updateGroup: (payload) => req("update_group", { method: "POST", body: { ...payload, username: state.user?.username } }),
  groupMember: (payload) => req("group_member", { method: "POST", body: { ...payload, actor: state.user?.username } }),
  joinGroup: (inviteCode) => req("join_group", { method: "POST", body: { inviteCode, username: state.user?.username } }),
  leaveGroup: (groupId) => req("leave_group", { method: "POST", body: { groupId, username: state.user?.username } }),

  getStatuses: () => req("get_statuses"),
  postStatus: (payload) => req("post_status", { method: "POST", body: { ...payload, username: state.user?.username } }),
  viewStatus: (statusId) => req("view_status", { method: "POST", body: { statusId, viewer: state.user?.username } }),
  deleteStatus: (statusId) => req("delete_status", { method: "POST", body: { statusId, username: state.user?.username } }),

  getPrefs: () => req("get_prefs", { params: { username: state.user?.username || "" } }),
  updatePrefs: (prefs) => req("update_prefs", { method: "POST", body: { ...prefs, username: state.user?.username } }),
  tunsaReply: (payload) => req("tunsa_reply", { method: "POST", body: { ...payload, username: state.user?.username } }),
  tempMailCreate: () => req("tempmail_create", { method: "POST", body: {} }),
  tempMailInbox: (inboxToken) => req("tempmail_inbox", { method: "POST", body: { inboxToken } }),
  tempMailMessage: (inboxToken, mailId) => req("tempmail_message", { method: "POST", body: { inboxToken, mailId } }),
  siteBuildStep: (payload) => req("site_build_step", { method: "POST", body: { ...payload, username: state.user?.username } }),
};

// Live WebSocket Relay Manager with Exponential Backoff & Heartbeat
export class CadenceLiveClient {
  constructor(onEvent, onConnChange) {
    this.onEvent = onEvent;
    this.onConnChange = onConnChange;
    this.ws = null;
    this.wsUrl = null;
    this.retry = 0;
    this.closed = false;
    this.pingTimer = null;
    this.retryTimer = null;
  }

  async connect() {
    this.closed = false;
    try {
      const cfg = await api.config(this.retry > 1);
      state.relayOnline = Boolean(cfg.relayOnline);
      this.wsUrl = cfg.wsUrl || null;
      if (!this.wsUrl) {
        this._setStatus(false);
        this._scheduleReconnect(12000);
        return;
      }
      this._openSocket(this.wsUrl);
    } catch {
      this._setStatus(false);
      this._scheduleReconnect(8000);
    }
  }

  _openSocket(url) {
    if (this.ws) {
      try { this.ws.close(); } catch {}
    }
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      this._setStatus(false);
      this._scheduleReconnect(6000);
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.retry = 0;
      this._setStatus(true);
      if (state.user) {
        ws.send(JSON.stringify({
          type: "auth",
          username: state.user.username,
          displayName: state.user.displayName,
          pfp: state.user.pfp || null,
        }));
      }
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: "ping" }));
      }, 20000);
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === "pong") return;
        this.onEvent(msg);
      } catch {}
    };

    ws.onclose = () => {
      clearInterval(this.pingTimer);
      this._setStatus(false);
      if (!this.closed) this._scheduleReconnect();
    };

    ws.onerror = () => {
      try { ws.close(); } catch {}
    };
  }

  _setStatus(connected) {
    state.wsConnected = connected;
    this.onConnChange?.(connected);
  }

  _scheduleReconnect(customMs = null) {
    clearTimeout(this.retryTimer);
    if (this.closed) return;
    const delay = customMs || Math.min(18000, 1200 * Math.pow(1.6, this.retry++));
    this.retryTimer = setTimeout(() => this.connect(), delay);
  }

  send(obj) {
    if (this.ws && this.ws.readyState === 1) {
      try { this.ws.send(JSON.stringify(obj)); return true; } catch {}
    }
    return false;
  }

  disconnect() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    try { this.ws?.close(); } catch {}
  }
}
