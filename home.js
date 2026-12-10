// home.js - AS Messages Real-Time Cloud Messaging Client (iOS Themed)
// Connected to yasamarium/msg-db-users, msg-db-messages, msg-db-rooms & msg-media-storage
(function () {
  "use strict";

  // ---------------------------------------------------------------------------
  // Vector SVG Icons Registry (Strictly Zero Emojis)
  // ---------------------------------------------------------------------------
  const ICONS = {
    checkSingle: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
    checkDouble: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 6 9 17 4 12"/><polyline points="22 10 13 19 11 17"/></svg>`,
    play: `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
    pause: `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`,
    verified: `<svg class="verified-badge-svg" width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M22.5 12.5c0-1.58-.88-2.95-2.18-3.69.46-1.54.2-3.21-.81-4.32-1.01-1.01-2.68-1.27-4.22-.81-.74-1.3-2.11-2.18-3.69-2.18s-2.95.88-3.69 2.18c-1.54-.46-3.21-.2-4.22.81-1.01 1.01-1.27 2.68-.81 4.22-1.3.74-2.18 2.11-2.18 3.69s.88 2.95 2.18 3.69c-.46 1.54-.2 3.21.81 4.32 1.01 1.01 2.68 1.27 4.22.81.74 1.3 2.11 2.18 3.69 2.18s2.95-.88 3.69-2.18c1.54.46 3.21.2 4.22-.81 1.01-1.01 1.27-2.68.81-4.32 1.3-.74 2.18-2.11 2.18-3.69z" fill="#0095f6"/><path d="M10.2 16.2l-3.5-3.5 1.4-1.4 2.1 2.1 5.3-5.3 1.4 1.4-6.7 6.7z" fill="#ffffff"/></svg>`,
    ownerCrown: `<svg class="owner-crown-icon" width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm14 3c0 .6-.4 1-1 1H6c-.6 0-1-.4-1-1v-1h14v1z"/></svg>`,
    userPlus: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>`,
    eyeOpen: `<svg class="eye-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
    eyeOff: `<svg class="eye-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" y1="2" x2="22" y2="22"/></svg>`,
    copy: `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
    reply: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg>`,
  };

  // ---------------------------------------------------------------------------
  // iOS Initial Avatar & Palette System (Blue, Pink, Purple, Red)
  // ---------------------------------------------------------------------------
  const IOS_ACCENT_COLORS = ["init-blue", "init-pink", "init-purple", "init-red"];

  function getAvatarColorClass(str) {
    if (!str) return IOS_ACCENT_COLORS[0];
    const clean = str.replace(/^@+/, "").trim().toLowerCase();
    if (clean === "as") return "init-owner-purple";
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = (hash * 31 + str.charCodeAt(i)) >>> 0;
    }
    return IOS_ACCENT_COLORS[hash % IOS_ACCENT_COLORS.length];
  }

  function renderOwnerBadgeHtml(mini = false) {
    if (mini) {
      return `<span class="owner-badge-mini">${ICONS.ownerCrown}Owner</span>`;
    }
    return `<span class="owner-tag-badge">${ICONS.ownerCrown}<span class="owner-text">Owner</span><span class="exclusive-pill">Exclusive</span></span>`;
  }

  function getInitialLetter(name, fallback = "U") {
    const clean = (name || fallback).replace(/^@+/, "").trim();
    return (clean[0] || fallback).toUpperCase();
  }

  function renderAvatarHtml(name, pfp, sizeClass = "avatar-md", extraClasses = "") {
    const safeName = escapeHtml(name || "User");
    const initial = getInitialLetter(name);
    const colorClass = getAvatarColorClass(name);

    if (pfp && typeof pfp === "string" && !pfp.includes("unsplash.com") && pfp.trim().length > 0) {
      const safeUrl = escapeHtml(pfp.trim());
      return `<img class="user-avatar-img ${sizeClass} ${extraClasses}" src="${safeUrl}" alt="${safeName}" onerror="this.onerror=null; this.outerHTML='<div class=\\'initial-avatar ${sizeClass} ${colorClass} ${extraClasses}\\'>${initial}</div>'">`;
    }

    return `<div class="initial-avatar ${sizeClass} ${colorClass} ${extraClasses}">${initial}</div>`;
  }

  // Telegram/WhatsApp group chat distinctive sender colors
  const SENDER_COLORS = [
    "#0a84ff", // iOS Blue
    "#ff375f", // iOS Pink
    "#bf5af2", // iOS Purple
    "#ff453a", // iOS Red
    "#30d158", // iOS Green
    "#5e5ce6", // iOS Indigo
    "#64d2ff", // iOS Cyan
    "#ffd60a", // iOS Yellow
    "#ff9f0a", // iOS Orange
    "#ac8e68", // iOS Brown
  ];

  function getSenderColor(name) {
    if (!name) return SENDER_COLORS[0];
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    }
    return SENDER_COLORS[hash % SENDER_COLORS.length];
  }

  // ---------------------------------------------------------------------------
  // Web Audio Synthesized Chimes (Sent / Received)
  // ---------------------------------------------------------------------------
  let audioCtx = null;
  function getAudioContext() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
    return audioCtx;
  }

  // ---------------------------------------------------------------------------
  // iOS Taptic Engine System
  // ---------------------------------------------------------------------------
  const Taptic = {
    selection: () => { try { navigator.vibrate?.(6); } catch (_) {} },
    light: () => { try { navigator.vibrate?.(10); } catch (_) {} },
    medium: () => { try { navigator.vibrate?.(18); } catch (_) {} },
    heavy: () => { try { navigator.vibrate?.(26); } catch (_) {} },
    reaction: () => { try { navigator.vibrate?.([8, 25, 12]); } catch (_) {} },
    success: () => { try { navigator.vibrate?.([10, 35, 15]); } catch (_) {} },
    warning: () => { try { navigator.vibrate?.([15, 50, 20]); } catch (_) {} },
    error: () => { try { navigator.vibrate?.([20, 30, 20, 30, 25]); } catch (_) {} },
  };

  function playIosSound(type = "sent") {
    try {
      const ctx = getAudioContext();
      if (!ctx) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === "sent") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(540, now);
        osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (type === "received") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(680, now);
        osc.frequency.setValueAtTime(860, now + 0.05);
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === "pop") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.exponentialRampToValueAtTime(100, now + 0.04);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        osc.start(now);
        osc.stop(now + 0.05);
      } else if (type === "tapback") {
        osc.type = "sine";
        osc.frequency.setValueAtTime(750, now);
        gain.gain.setValueAtTime(0.07, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (type === "refresh") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(1100, now);
        osc.frequency.exponentialRampToValueAtTime(450, now + 0.06);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        osc.start(now);
        osc.stop(now + 0.07);
      }
    } catch (_) {}
  }

  function playChime(type = "sent") {
    playIosSound(type);
  }

  // ---------------------------------------------------------------------------
  // Session State
  // ---------------------------------------------------------------------------
  let currentUser = null;
  let sessionToken = null;

  try {
    const savedUser = localStorage.getItem("as_user") || localStorage.getItem("as_msg_current_user");
    const savedToken = localStorage.getItem("as_token") || localStorage.getItem("as_msg_token");
    if (savedUser && savedToken) {
      currentUser = JSON.parse(savedUser);
      sessionToken = savedToken;
      if (currentUser.username === "cloud_pilot") {
        currentUser = null;
        sessionToken = null;
        localStorage.removeItem("as_user");
        localStorage.removeItem("as_token");
        localStorage.removeItem("as_msg_current_user");
        localStorage.removeItem("as_msg_token");
      } else {
        localStorage.setItem("as_user", JSON.stringify(currentUser));
        localStorage.setItem("as_token", sessionToken);
        localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
        localStorage.setItem("as_msg_token", sessionToken);
      }
    }
  } catch (_) {}

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const msgWorkspace = document.getElementById("msgWorkspace");
  const msgSidebar = document.getElementById("msgSidebar");
  const msgChatPane = document.getElementById("msgChatPane");
  const conversationList = document.getElementById("conversationList");
  const chatSearchInput = document.getElementById("chatSearchInput");
  const openNewChatBtn = document.getElementById("openNewChatBtn");
  const mobileBackBtn = document.getElementById("mobileBackBtn");

  // Navigation Left Rail Profile
  const userProfileChip = document.getElementById("userProfileChip");
  const navUserAvatarSlot = document.getElementById("navUserAvatarSlot");
  const navDisplayName = document.getElementById("navDisplayName");
  const navUsername = document.getElementById("navUsername");
  const relayStatusText = document.getElementById("relayStatusText");

  // Chat Header Elements
  const chatHeaderProfile = document.getElementById("chatHeaderProfile");
  const activeContactAvatarSlot = document.getElementById("activeContactAvatarSlot");
  const activeContactStatusDot = null;
  const activeContactName = document.getElementById("activeContactName");
  const activeContactHandle = document.getElementById("activeContactHandle");
  const activeContactStatus = null;
  const activeVerifiedBadge = document.getElementById("activeVerifiedBadge");
  const activeOwnerBadge = document.getElementById("activeOwnerBadge");
  const openContactInfoBtn = document.getElementById("openContactInfoBtn");

  // Message Container
  const chatMessagesContainer = document.getElementById("chatMessagesContainer");
  const messagesFlow = document.getElementById("messagesFlow");
  const scrollBottomBtn = document.getElementById("scrollBottomBtn");

  // Composer Elements
  const composerCapsule = document.getElementById("composerCapsule");
  const messageTextInput = document.getElementById("messageTextInput");
  const sendMessageBtn = document.getElementById("sendMessageBtn");
  const attachMediaBtn = document.getElementById("attachMediaBtn");
  const mediaFileInput = document.getElementById("mediaFileInput");
  const voiceRecordBtn = document.getElementById("voiceRecordBtn");
  const recordingLiveBar = document.getElementById("recordingLiveBar");
  const recordingTime = document.getElementById("recordingTime");
  const cancelRecordBtn = document.getElementById("cancelRecordBtn");
  const sendRecordBtn = document.getElementById("sendRecordBtn");

  // Reply Banner Elements
  const composerReplyBanner = document.getElementById("composerReplyBanner");
  const replyBannerTitle = document.getElementById("replyBannerTitle");
  const replyBannerSnippet = document.getElementById("replyBannerSnippet");
  const closeReplyBannerBtn = document.getElementById("closeReplyBannerBtn");

  // Blocked Banner Elements
  const composerBlockedBanner = document.getElementById("composerBlockedBanner");
  const composerBlockedText = document.getElementById("composerBlockedText");
  const composerUnblockBtn = document.getElementById("composerUnblockBtn");

  // Media Preview Modal Elements
  const mediaPreviewModal = document.getElementById("mediaPreviewModal");
  const mediaPreviewImage = document.getElementById("mediaPreviewImage");
  const mediaPreviewFileInfo = document.getElementById("mediaPreviewFileInfo");
  const mediaPreviewFileName = document.getElementById("mediaPreviewFileName");
  const mediaPreviewFileSize = document.getElementById("mediaPreviewFileSize");
  const mediaPreviewCaption = document.getElementById("mediaPreviewCaption");
  const cancelMediaPreviewBtn = document.getElementById("cancelMediaPreviewBtn");
  const discardMediaBtn = document.getElementById("discardMediaBtn");
  const sendMediaPreviewBtn = document.getElementById("sendMediaPreviewBtn");
  const sendMediaBtnText = document.getElementById("sendMediaBtnText");

  // Settings Blocklist Container
  const settingsBlocklistContainer = document.getElementById("settingsBlocklistContainer");

  // iOS Two-Step Confirmation Modal Elements
  const twoStepConfirmModal = document.getElementById("twoStepConfirmModal");
  const twoStepBadge = document.getElementById("twoStepBadge");
  const twoStepIconWrap = document.getElementById("twoStepIconWrap");
  const twoStepTitle = document.getElementById("twoStepTitle");
  const twoStepDesc = document.getElementById("twoStepDesc");
  const twoStepCancelBtn = document.getElementById("twoStepCancelBtn");
  const twoStepPrimaryBtn = document.getElementById("twoStepPrimaryBtn");
  const closeTwoStepModalBtn = document.getElementById("closeTwoStepModalBtn");

  // Active Reply State
  let activeReply = null;

  // Instagram-Style Auth Elements
  const authOverlay = document.getElementById("authOverlay");
  const tabLogin = document.getElementById("tabLogin");
  const tabSignup = document.getElementById("tabSignup");
  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");
  const authErrorBanner = document.getElementById("authErrorBanner");
  const authErrorText = document.getElementById("authErrorText");

  const loginUsername = document.getElementById("loginUsername");
  const loginPassword = document.getElementById("loginPassword");
  const loginSubmitBtn = document.getElementById("loginSubmitBtn");
  const switchToSignupBtn = document.getElementById("switchToSignupBtn");

  const signupAvatarSlot = document.getElementById("signupAvatarSlot");
  const signupAvatarUploadBtn = document.getElementById("signupAvatarUploadBtn");
  const signupAvatarFileInput = document.getElementById("signupAvatarFileInput");
  const signupUsername = document.getElementById("signupUsername");
  const signupDisplayName = document.getElementById("signupDisplayName");
  const signupPassword = document.getElementById("signupPassword");
  const signupBio = document.getElementById("signupBio");
  const signupSubmitBtn = document.getElementById("signupSubmitBtn");
  const switchToLoginBtn = document.getElementById("switchToLoginBtn");

  // Telegram Auth Elements
  const tabTelegram = document.getElementById("tabTelegram");
  const telegramForm = document.getElementById("telegramForm");
  const quickTgLoginBtn = document.getElementById("quickTgLoginBtn");
  const quickTgSignupBtn = document.getElementById("quickTgSignupBtn");
  const tgStepInput = document.getElementById("tgStepInput");
  const tgStepVerify = document.getElementById("tgStepVerify");
  const tgUsername = document.getElementById("tgUsername");
  const tgStartBtn = document.getElementById("tgStartBtn");
  const tgDisplayCode = document.getElementById("tgDisplayCode");
  const tgCopyCodeBtn = document.getElementById("tgCopyCodeBtn");
  const tgCopyBtnText = document.getElementById("tgCopyBtnText");
  const tgLiveStatus = document.getElementById("tgLiveStatus");
  const tgDirectLinkBtn = document.getElementById("tgDirectLinkBtn");
  const tgBackBtn = document.getElementById("tgBackBtn");
  const switchToLoginFromTgBtn = document.getElementById("switchToLoginFromTgBtn");

  // WhatsApp Auth Elements
  const tabWhatsApp = document.getElementById("tabWhatsApp");
  const whatsappForm = document.getElementById("whatsappForm");
  const quickWaLoginBtn = document.getElementById("quickWaLoginBtn");
  const quickWaSignupBtn = document.getElementById("quickWaSignupBtn");
  const waStepInput = document.getElementById("waStepInput");
  const waStepVerify = document.getElementById("waStepVerify");
  const waPhone = document.getElementById("waPhone") || document.getElementById("waUsername");
  const waHandle = document.getElementById("waHandle");
  const waStartBtn = document.getElementById("waStartBtn");
  const waTargetDisplay = document.getElementById("waTargetDisplay");
  const waCodeInput = document.getElementById("waCodeInput");
  const waVerifyBtn = document.getElementById("waVerifyBtn");
  const waLiveStatus = document.getElementById("waLiveStatus");
  const waResendBtn = document.getElementById("waResendBtn");
  const waBackBtn = document.getElementById("waBackBtn");
  const switchToLoginFromWaBtn = document.getElementById("switchToLoginFromWaBtn");

  let activeWaPhone = "";
  let activeWaChallenge = "";

  // Email Auth Elements
  const tabEmail = document.getElementById("tabEmail");
  const emailForm = document.getElementById("emailForm");
  const quickEmailLoginBtn = document.getElementById("quickEmailLoginBtn");
  const quickEmailSignupBtn = document.getElementById("quickEmailSignupBtn");
  const emailStepInput = document.getElementById("emailStepInput");
  const emailStepVerify = document.getElementById("emailStepVerify");
  const homeEmailInput = document.getElementById("homeEmailInput");
  const homeEmailUsername = document.getElementById("homeEmailUsername");
  const emailSendBtn = document.getElementById("emailSendBtn");
  const homeEmailTargetDisplay = document.getElementById("homeEmailTargetDisplay");
  const homeEmailCodeInput = document.getElementById("homeEmailCodeInput");
  const emailVerifyBtn = document.getElementById("emailVerifyBtn");
  const homeEmailLiveStatus = document.getElementById("homeEmailLiveStatus");
  const homeEmailResendBtn = document.getElementById("homeEmailResendBtn");
  const homeEmailBackBtn = document.getElementById("homeEmailBackBtn");
  const switchToLoginFromEmailBtn = document.getElementById("switchToLoginFromEmailBtn");

  let activeEmailAddress = "";
  let activeEmailChallenge = "";

  let signupUploadedPfp = null;

  // Profile Modal Elements
  const profileModal = document.getElementById("profileModal");
  const closeProfileModalBtn = document.getElementById("closeProfileModalBtn");
  const editPfpSlot = document.getElementById("editPfpSlot");
  const uploadPfpTrigger = document.getElementById("uploadPfpTrigger");
  const pfpFileInput = document.getElementById("pfpFileInput");
  const removePfpBtn = document.getElementById("removePfpBtn");
  const inputUsername = document.getElementById("inputUsername");
  const inputDisplayName = document.getElementById("inputDisplayName");
  const inputBio = document.getElementById("inputBio");
  const inputOldPassword = document.getElementById("inputOldPassword");
  const inputNewPassword = document.getElementById("inputNewPassword");
  const saveProfileBtn = document.getElementById("saveProfileBtn");
  const logoutBtn = document.getElementById("logoutBtn");

  let profileEditUploadedPfp = undefined; // undefined = keep, null = remove, string = new url

  // Contact Info Sheet Modal Elements
  const contactInfoModal = document.getElementById("contactInfoModal");
  const closeContactInfoBtn = document.getElementById("closeContactInfoBtn");
  const contactSheetAvatarSlot = document.getElementById("contactSheetAvatarSlot");
  const contactSheetStatusDot = null;
  const contactSheetName = document.getElementById("contactSheetName");
  const contactSheetHandle = document.getElementById("contactSheetHandle");
  const contactSheetVerified = document.getElementById("contactSheetVerified");
  const contactSheetHero = document.getElementById("contactSheetHero");
  const contactSheetOwnerBadge = document.getElementById("contactSheetOwnerBadge");
  const ownerBlockAlertModal = document.getElementById("ownerBlockAlertModal");
  const closeOwnerBlockAlertBtn = document.getElementById("closeOwnerBlockAlertBtn");

  function showOwnerBlockAlert() {
    if (ownerBlockAlertModal) {
      ownerBlockAlertModal.style.display = "flex";
    }
  }

  function hideOwnerBlockAlert() {
    if (ownerBlockAlertModal) {
      ownerBlockAlertModal.style.display = "none";
    }
  }

  if (closeOwnerBlockAlertBtn) {
    closeOwnerBlockAlertBtn.addEventListener("click", hideOwnerBlockAlert);
  }
  if (ownerBlockAlertModal) {
    ownerBlockAlertModal.addEventListener("click", (e) => {
      if (e.target === ownerBlockAlertModal) hideOwnerBlockAlert();
    });
  }
  const copyContactHandleBtn = document.getElementById("copyContactHandleBtn");
  const copyHandleText = document.getElementById("copyHandleText");
  const contactSheetStatusPill = null;
  const contactSheetJoinDate = document.getElementById("contactSheetJoinDate");
  const contactSheetBio = document.getElementById("contactSheetBio");
  const contactSheetActions = document.getElementById("contactSheetActions");

  // New Chat Modal Elements
  const newChatModal = document.getElementById("newChatModal");
  const closeNewChatModalBtn = document.getElementById("closeNewChatModalBtn");
  const newChatHandleInput = document.getElementById("newChatHandleInput");
  const quickContactsList = document.getElementById("quickContactsList");
  const startChatByHandleBtn = document.getElementById("startChatByHandleBtn");

  // Media Lightbox Elements
  const mediaLightbox = document.getElementById("mediaLightbox");
  const closeLightboxBtn = document.getElementById("closeLightboxBtn");
  const lightboxImage = document.getElementById("lightboxImage");
  const lightboxCaption = document.getElementById("lightboxCaption");

  // ---------------------------------------------------------------------------
  // Conversation & Sync State
  // ---------------------------------------------------------------------------
  let activeConvoId = "room_general";
  let activeConvoMeta = {
    id: "room_general",
    type: "channel",
    handle: "general",
    name: "Global Lounge",
    pfp: null,
    status: "Active Community",
    verified: true,
    createdAt: 1788880000000,
    bio: "The public lounge for all AS Cloud community members.",
  };
  let conversations = [];
  let loadedMessageIds = new Set();
  let lastMessageTimestamp = 0;

  // ---------------------------------------------------------------------------
  // Client-Side Fast Storage Cache (Instant 0ms UI, zero lag, no disappearing chats)
  // ---------------------------------------------------------------------------
  function getLocalConvosKey() {
    return currentUser ? `as_msg_convos_${currentUser.username.toLowerCase()}` : "as_msg_convos_guest";
  }

  function getLocalChatMsgsKey(chatId) {
    return `as_msg_chat_${chatId}`;
  }

  function loadLocalConvos() {
    try {
      const raw = localStorage.getItem(getLocalConvosKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          conversations = parsed;
          return true;
        }
      }
    } catch (_) {}
    return false;
  }

  function saveLocalConvos() {
    try {
      if (currentUser && Array.isArray(conversations)) {
        localStorage.setItem(getLocalConvosKey(), JSON.stringify(conversations));
      }
    } catch (_) {}
  }

  let chatSessionCounter = 0;

  function loadLocalChatMessages(chatId) {
    if (!chatId) return [];
    try {
      const raw = localStorage.getItem(getLocalChatMsgsKey(chatId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          // Strictly purge any foreign messages that do not belong to this chatId
          const cleaned = parsed.filter((m) => {
            if (!m || !m.id) return false;
            if (m.chatId && m.chatId !== chatId) return false;
            if (chatId.startsWith("dm_")) {
              const parts = chatId.replace("dm_", "").split("__");
              const s = (m.sender || "").toLowerCase();
              const r = (m.recipient || "").toLowerCase();
              if (s && !parts.includes(s)) return false;
              if (r && !parts.includes(r)) return false;
            }
            return true;
          });
          if (cleaned.length !== parsed.length) {
            saveLocalChatMessages(chatId, cleaned);
          }
          return cleaned;
        }
      }
    } catch (_) {}
    return [];
  }

  function saveLocalChatMessages(chatId, msgs) {
    try {
      if (chatId && Array.isArray(msgs)) {
        const tagged = msgs
          .filter((m) => m && m.id && (!m.chatId || m.chatId === chatId))
          .map((m) => (m.chatId ? m : { ...m, chatId }));
        const slice = tagged.slice(-150);
        localStorage.setItem(getLocalChatMsgsKey(chatId), JSON.stringify(slice));
      }
    } catch (_) {}
  }

  function appendLocalChatMessage(chatId, newMsg) {
    if (!chatId || !newMsg || !newMsg.id) return;
    if (newMsg.chatId && newMsg.chatId !== chatId) return;
    try {
      const existing = loadLocalChatMessages(chatId);
      if (!existing.some((m) => m.id === newMsg.id)) {
        existing.push({ ...newMsg, chatId });
        saveLocalChatMessages(chatId, existing);
      }
    } catch (_) {}
  }

  function renderLoadingSkeleton() {
    return `
      <div class="chat-loading-skeleton" id="chatLoadingSkeleton" aria-label="Loading messages">
        <div class="skeleton-bubble incoming">
          <div class="skeleton-line" style="width: 140px;"></div>
          <div class="skeleton-line" style="width: 85px;"></div>
        </div>
        <div class="skeleton-bubble outgoing">
          <div class="skeleton-line" style="width: 165px;"></div>
        </div>
        <div class="skeleton-bubble incoming">
          <div class="skeleton-line" style="width: 210px;"></div>
          <div class="skeleton-line" style="width: 110px;"></div>
        </div>
        <div class="skeleton-bubble outgoing">
          <div class="skeleton-line" style="width: 130px;"></div>
          <div class="skeleton-line" style="width: 75px;"></div>
        </div>
      </div>
    `;
  }

  let syncInterval = null;
  let isPolling = false;

  // ---------------------------------------------------------------------------
  // Date & Format Helpers
  // ---------------------------------------------------------------------------
  function formatTime(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    let hours = date.getHours();
    const minutes = date.getMinutes().toString().padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12 || 12;
    return `${hours}:${minutes} ${ampm}`;
  }

  function formatWhatsAppDate(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    const now = new Date();

    const isToday = date.toDateString() === now.toDateString();
    if (isToday) {
      let hours = date.getHours();
      const minutes = date.getMinutes().toString().padStart(2, "0");
      const ampm = hours >= 12 ? "PM" : "AM";
      hours = hours % 12 || 12;
      return `${hours}:${minutes} ${ampm}`;
    }

    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    }

    const diffMs = now - date;
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays < 7) {
      const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      return days[date.getDay()];
    }

    const day = date.getDate().toString().padStart(2, "0");
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  function formatJoinDate(timestamp) {
    if (!timestamp) return "February 1990";
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return "February 1990";
    const months = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December"
    ];
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    const day = d.getDate();
    if (year === 1990 || timestamp === 633830400000) {
      return "Joined February 1990";
    }
    return `Joined ${day} ${month} ${year}`;
  }

  function escapeHtml(str) {
    if (!str) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  // ---------------------------------------------------------------------------
  // Authentication Handlers
  // ---------------------------------------------------------------------------
  let tgPollInterval = null;
  let activeTgCode = null;

  function stopTgPolling() {
    if (tgPollInterval) {
      clearInterval(tgPollInterval);
      tgPollInterval = null;
    }
  }

  function resetTgView() {
    stopTgPolling();
    activeTgCode = null;
    if (tgStepInput) tgStepInput.style.display = "block";
    if (tgStepVerify) tgStepVerify.style.display = "none";
    if (tgStartBtn) {
      tgStartBtn.disabled = false;
      tgStartBtn.innerHTML = `
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/>
        </svg>
        Get Verification Link
      `;
    }
    if (tgLiveStatus) {
      tgLiveStatus.textContent = "Listening for your message...";
      tgLiveStatus.style.color = "#2aabee";
    }
  }

  function stopWaPolling() {
    if (waPollInterval) {
      clearInterval(waPollInterval);
      waPollInterval = null;
    }
  }

  function resetWaView() {
    stopWaPolling();
    activeWaPhone = "";
    activeWaChallenge = "";
    if (waStepInput) waStepInput.style.display = "block";
    if (waStepVerify) waStepVerify.style.display = "none";
    if (waCodeInput) waCodeInput.value = "";
    if (waStartBtn) {
      waStartBtn.disabled = false;
      waStartBtn.innerHTML = `
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.26-1.5-1.41-1.75-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.44.13-.14.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.61.19 1.16.17 1.6.1.49-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29z"/>
        </svg>
        Send WhatsApp Code
      `;
    }
    if (waVerifyBtn) {
      waVerifyBtn.disabled = false;
      waVerifyBtn.textContent = "Verify & Log In";
    }
    if (waLiveStatus) {
      waLiveStatus.textContent = "Verification code sent to WhatsApp";
      waLiveStatus.style.color = "#25D366";
    }
  }

  function isInviteCleared() {
    const cleared = localStorage.getItem("as_invite_cleared") === "true";
    const hasUser = !!(localStorage.getItem("as_user") || localStorage.getItem("as_msg_current_user"));
    return cleared || hasUser;
  }

  function renderHomeGateViews() {
    const homeInviteGateView = document.getElementById("homeInviteGateView");
    const homeMainPortalView = document.getElementById("homeMainPortalView");
    if (!homeInviteGateView || !homeMainPortalView) return;

    if (isInviteCleared()) {
      homeInviteGateView.style.display = "none";
      homeMainPortalView.style.display = "block";
    } else {
      homeInviteGateView.style.display = "block";
      homeMainPortalView.style.display = "none";
    }
  }

  function switchHomeInviteChoice(choice) {
    const tabChoiceMembership = document.getElementById("homeTabChoiceMembership");
    const tabChoiceInvite = document.getElementById("homeTabChoiceInvite");
    const inviteMembershipForm = document.getElementById("homeInviteMembershipForm");
    const inviteKeyForm = document.getElementById("homeInviteKeyForm");
    const inviteErrorBanner = document.getElementById("homeInviteErrorBanner");

    if (inviteErrorBanner) inviteErrorBanner.style.display = "none";

    if (choice === "invite") {
      if (tabChoiceInvite) tabChoiceInvite.classList.add("active");
      if (tabChoiceMembership) tabChoiceMembership.classList.remove("active");
      if (inviteMembershipForm) inviteMembershipForm.style.display = "none";
      if (inviteKeyForm) {
        inviteKeyForm.style.display = "flex";
        const inp = document.getElementById("homeInviteKeyInput");
        if (inp) inp.focus();
      }
    } else {
      if (tabChoiceMembership) tabChoiceMembership.classList.add("active");
      if (tabChoiceInvite) tabChoiceInvite.classList.remove("active");
      if (inviteKeyForm) inviteKeyForm.style.display = "none";
      if (inviteMembershipForm) {
        inviteMembershipForm.style.display = "flex";
        const inp = document.getElementById("homeInviteMembershipCode");
        if (inp) inp.focus();
      }
    }
  }

  async function handleHomeVerifyInvite(type) {
    const inviteErrorBanner = document.getElementById("homeInviteErrorBanner");
    const inviteErrorText = document.getElementById("homeInviteErrorText");
    const inviteSuccessBanner = document.getElementById("homeInviteSuccessBanner");
    const inviteSuccessText = document.getElementById("homeInviteSuccessText");
    const membershipBtn = document.getElementById("homeInviteMembershipBtn");
    const inviteKeyBtn = document.getElementById("homeInviteKeyBtn");
    const membershipInput = document.getElementById("homeInviteMembershipCode");
    const inviteKeyInput = document.getElementById("homeInviteKeyInput");

    if (inviteErrorBanner) inviteErrorBanner.style.display = "none";
    if (inviteSuccessBanner) inviteSuccessBanner.style.display = "none";

    const btn = type === "invite" ? inviteKeyBtn : membershipBtn;
    const input = type === "invite" ? inviteKeyInput : membershipInput;
    const codeVal = input ? input.value.trim() : "";

    if (!codeVal) {
      if (inviteErrorBanner && inviteErrorText) {
        inviteErrorText.textContent = type === "invite"
          ? "Please enter an invitation key."
          : "Please enter your permanent membership code.";
        inviteErrorBanner.style.display = "flex";
      }
      if (input) input.focus();
      return;
    }

    const origBtnContent = btn ? btn.innerHTML : "";
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="auth-spinner" style="display:inline-block;width:14px;height:14px;border:2px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;animation:spin 0.6s linear infinite;margin-right:6px;vertical-align:-2px;"></span> Verifying...`;
    }

    try {
      const res = await fetch("/api/msg?action=verify_invite_gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: codeVal, type }),
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data && data.valid && data.passToken) {
        localStorage.setItem("as_invite_cleared", "true");
        localStorage.setItem("as_invite_pass", data.passToken);

        if (inviteSuccessBanner && inviteSuccessText) {
          inviteSuccessText.textContent = data.message || "Access Granted! Opening login portal...";
          inviteSuccessBanner.style.display = "flex";
        }

        if (btn) {
          btn.innerHTML = `<span>Access Granted ✓</span>`;
          btn.style.background = "linear-gradient(135deg, #10b981 0%, #059669 100%)";
        }

        setTimeout(() => {
          renderHomeGateViews();
          showAuthOverlay("login");
        }, 650);
      } else {
        const errMsg = (data && data.error) || (type === "invite"
          ? "Invalid or expired invitation key. Please check your key or use a membership code."
          : "Invalid permanent membership code. Please check and try again.");
        if (inviteErrorBanner && inviteErrorText) {
          inviteErrorText.textContent = errMsg;
          inviteErrorBanner.style.display = "flex";
        }
      }
    } catch (err) {
      if (inviteErrorBanner && inviteErrorText) {
        inviteErrorText.textContent = "Unable to connect to verification server. Please try again.";
        inviteErrorBanner.style.display = "flex";
      }
    } finally {
      if (btn && !localStorage.getItem("as_invite_cleared")) {
        btn.disabled = false;
        btn.innerHTML = origBtnContent;
      }
    }
  }

  function showAuthOverlay(mode = "login") {
    if (!authOverlay) return;
    renderHomeGateViews();
    authOverlay.style.display = "flex";
    hideAuthError();

    if (mode !== "telegram") {
      stopTgPolling();
    }
    if (mode !== "whatsapp") {
      stopWaPolling();
    }

    if (mode === "login") {
      if (tabLogin) tabLogin.classList.add("active");
      if (tabSignup) tabSignup.classList.remove("active");
      if (tabTelegram) tabTelegram.classList.remove("active");
      if (tabWhatsApp) tabWhatsApp.classList.remove("active");
      if (tabEmail) tabEmail.classList.remove("active");
      if (loginForm) loginForm.style.display = "flex";
      if (signupForm) signupForm.style.display = "none";
      if (telegramForm) telegramForm.style.display = "none";
      if (whatsappForm) whatsappForm.style.display = "none";
      if (emailForm) emailForm.style.display = "none";
      if (loginUsername) loginUsername.focus();
    } else if (mode === "signup") {
      if (tabSignup) tabSignup.classList.add("active");
      if (tabLogin) tabLogin.classList.remove("active");
      if (tabTelegram) tabTelegram.classList.remove("active");
      if (tabWhatsApp) tabWhatsApp.classList.remove("active");
      if (tabEmail) tabEmail.classList.remove("active");
      if (loginForm) loginForm.style.display = "none";
      if (signupForm) signupForm.style.display = "flex";
      if (telegramForm) telegramForm.style.display = "none";
      if (whatsappForm) whatsappForm.style.display = "none";
      if (emailForm) emailForm.style.display = "none";
      signupUploadedPfp = null;
      updateSignupAvatarPreview();
      if (signupUsername) signupUsername.focus();
    } else if (mode === "telegram") {
      if (tabTelegram) tabTelegram.classList.add("active");
      if (tabLogin) tabLogin.classList.remove("active");
      if (tabSignup) tabSignup.classList.remove("active");
      if (tabWhatsApp) tabWhatsApp.classList.remove("active");
      if (tabEmail) tabEmail.classList.remove("active");
      if (loginForm) loginForm.style.display = "none";
      if (signupForm) signupForm.style.display = "none";
      if (telegramForm) telegramForm.style.display = "flex";
      if (whatsappForm) whatsappForm.style.display = "none";
      if (emailForm) emailForm.style.display = "none";

      const prefill = (loginUsername?.value || signupUsername?.value || "").trim();
      if (prefill && tgUsername && !tgUsername.value) {
        tgUsername.value = prefill;
      }
      resetTgView();
      if (tgUsername) tgUsername.focus();
    } else if (mode === "whatsapp") {
      if (tabWhatsApp) tabWhatsApp.classList.add("active");
      if (tabLogin) tabLogin.classList.remove("active");
      if (tabSignup) tabSignup.classList.remove("active");
      if (tabTelegram) tabTelegram.classList.remove("active");
      if (tabEmail) tabEmail.classList.remove("active");
      if (loginForm) loginForm.style.display = "none";
      if (signupForm) signupForm.style.display = "none";
      if (telegramForm) telegramForm.style.display = "none";
      if (whatsappForm) whatsappForm.style.display = "flex";
      if (emailForm) emailForm.style.display = "none";

      const prefill = (loginUsername?.value || signupUsername?.value || "").trim();
      if (prefill && waPhone && !waPhone.value && /^\+?[\d\s().\u00A0\u202F-]{7,28}$/.test(prefill)) {
        waPhone.value = prefill;
      }
      resetWaView();
      if (waPhone) waPhone.focus();
    } else if (mode === "email") {
      if (tabEmail) tabEmail.classList.add("active");
      if (tabLogin) tabLogin.classList.remove("active");
      if (tabSignup) tabSignup.classList.remove("active");
      if (tabTelegram) tabTelegram.classList.remove("active");
      if (tabWhatsApp) tabWhatsApp.classList.remove("active");
      if (loginForm) loginForm.style.display = "none";
      if (signupForm) signupForm.style.display = "none";
      if (telegramForm) telegramForm.style.display = "none";
      if (whatsappForm) whatsappForm.style.display = "none";
      if (emailForm) emailForm.style.display = "flex";

      const prefill = (loginUsername?.value || signupUsername?.value || "").trim();
      if (prefill && homeEmailUsername && !homeEmailUsername.value) {
        homeEmailUsername.value = prefill;
      }
      resetHomeEmailView();
      if (homeEmailInput) homeEmailInput.focus();
    }
  }

  function hideAuthOverlay() {
    stopTgPolling();
    stopWaPolling();
    if (authOverlay) authOverlay.style.display = "none";
  }

  function showAuthError(msg) {
    if (authErrorBanner && authErrorText) {
      authErrorText.textContent = msg;
      authErrorBanner.style.display = "flex";
    }
  }

  function hideAuthError() {
    if (authErrorBanner) authErrorBanner.style.display = "none";
  }

  async function handleStartTgVerification() {
    const rawVal = (tgUsername?.value || "").trim();
    const handle = rawVal.toLowerCase().replace(/[^a-z0-9_]/g, "").trim();

    if (!handle || handle.length < 3) {
      showAuthError("Please enter a username with at least 3 characters (letters, numbers, underscores).");
      return;
    }

    hideAuthError();
    if (tgStartBtn) {
      tgStartBtn.disabled = true;
      tgStartBtn.textContent = "Generating Link...";
    }

    try {
      const res = await fetch(`/api/msg?action=tg_login_start&username=${encodeURIComponent(handle)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to start verification.");
      }

      activeTgCode = data.code;

      if (tgDisplayCode) tgDisplayCode.textContent = data.code;
      if (tgDirectLinkBtn) tgDirectLinkBtn.href = data.link || `https://t.me/skyformie?text=VERIFY%20${data.code}`;

      if (tgStepInput) tgStepInput.style.display = "none";
      if (tgStepVerify) tgStepVerify.style.display = "block";

      startTgPolling(data.code);
    } catch (err) {
      showAuthError(err.message);
      if (tgStartBtn) {
        tgStartBtn.disabled = false;
        tgStartBtn.innerHTML = `
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/>
          </svg>
          Get Verification Link
        `;
      }
    }
  }

  function startTgPolling(code) {
    stopTgPolling();

    tgPollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/msg?action=tg_login_check&code=${encodeURIComponent(code)}`);
        if (!res.ok) return;

        const data = await res.json();
        if (data.verified && data.token && data.user) {
          stopTgPolling();

          if (tgLiveStatus) {
            tgLiveStatus.innerHTML = "✅ <strong>Approved! Verified via Telegram 👍</strong>";
            tgLiveStatus.style.color = "#34c759";
          }

          setTimeout(async () => {
            currentUser = data.user;
            sessionToken = data.token;
            localStorage.setItem("as_user", JSON.stringify(currentUser));
            localStorage.setItem("as_token", sessionToken);
            localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
            localStorage.setItem("as_msg_token", sessionToken);

            hideAuthOverlay();
            renderNavProfile();

            await loadConversations();
            await openChat(activeConvoId);
            startSyncEngine();
          }, 800);
        }
      } catch (_) {}
    }, 1500);
  }

  async function handleStartWaVerification() {
    const rawVal = (waPhone?.value || "").trim();
    const cleanPhone = rawVal.replace(/[^0-9]/g, "");
    const handleVal = (waHandle?.value || "").trim();

    if (!cleanPhone || cleanPhone.length < 7 || cleanPhone.length > 16) {
      showAuthError("Please enter a valid WhatsApp phone number with country code (e.g. +91 98765 43210).");
      return;
    }

    hideAuthError();
    if (waStartBtn) {
      waStartBtn.disabled = true;
      waStartBtn.textContent = "Sending Code...";
    }

    try {
      const res = await fetch(`/api/msg?action=wa_login_start&phone=${encodeURIComponent(cleanPhone)}&username=${encodeURIComponent(handleVal)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send WhatsApp verification code.");
      }

      activeWaPhone = data.phone || cleanPhone;
      activeWaChallenge = data.challenge || "";
      if (waTargetDisplay) waTargetDisplay.textContent = `+${activeWaPhone}`;
      if (waStepInput) waStepInput.style.display = "none";
      if (waStepVerify) waStepVerify.style.display = "block";
      if (waCodeInput) {
        waCodeInput.value = "";
        waCodeInput.focus();
      }
      if (waStartBtn) {
        waStartBtn.disabled = false;
        waStartBtn.innerHTML = `
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.26-1.5-1.41-1.75-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.44.13-.14.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.61.19 1.16.17 1.6.1.49-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29z"/>
          </svg>
          Send WhatsApp Code
        `;
      }
    } catch (err) {
      showAuthError(err.message);
      if (waStartBtn) {
        waStartBtn.disabled = false;
        waStartBtn.innerHTML = `
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.225 8.225 0 0 1 2.41 5.83c0 4.54-3.7 8.24-8.24 8.24-1.48 0-2.93-.4-4.2-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.196 8.196 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24m4.52 11.66c-.25-.13-1.47-.72-1.7-.81-.23-.08-.39-.13-.56.13-.17.25-.64.81-.79.97-.14.17-.29.19-.54.06-.25-.13-1.06-.39-2.02-1.25-.75-.67-1.26-1.5-1.41-1.75-.14-.25-.02-.39.11-.51.11-.11.25-.29.37-.44.13-.14.17-.25.25-.42.08-.17.04-.31-.02-.44-.06-.13-.56-1.35-.77-1.85-.2-.49-.41-.42-.56-.43h-.48c-.17 0-.44.06-.67.31-.23.25-.88.86-.88 2.1 0 1.24.9 2.44 1.03 2.61.13.17 1.77 2.7 4.29 3.79.6.26 1.07.41 1.44.53.61.19 1.16.17 1.6.1.49-.07 1.47-.6 1.68-1.18.21-.58.21-1.07.15-1.18-.06-.1-.23-.17-.48-.29z"/>
          </svg>
          Send WhatsApp Code
        `;
      }
    }
  }

  async function handleVerifyHomeWaCode() {
    const codeVal = (waCodeInput?.value || "").replace(/\D/g, "").slice(0, 6);
    if (!codeVal || codeVal.length < 5) {
      showAuthError("Please enter the 6-digit verification code sent to your WhatsApp.");
      return;
    }

    hideAuthError();
    if (waVerifyBtn) {
      waVerifyBtn.disabled = true;
      waVerifyBtn.textContent = "Verifying...";
    }

    try {
      const res = await fetch(`/api/msg?action=wa_login_check&phone=${encodeURIComponent(activeWaPhone)}&code=${encodeURIComponent(codeVal)}&challenge=${encodeURIComponent(activeWaChallenge)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Verification failed. Please check the code.");
      }

      if (waLiveStatus) {
        waLiveStatus.innerHTML = "✅ <strong>Verified! Authenticating...</strong>";
        waLiveStatus.style.color = "#34c759";
      }

      setTimeout(async () => {
        currentUser = data.user;
        sessionToken = data.token;
        localStorage.setItem("as_user", JSON.stringify(currentUser));
        localStorage.setItem("as_token", sessionToken);
        localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
        localStorage.setItem("as_msg_token", sessionToken);

        hideAuthOverlay();
        renderNavProfile();

        await loadConversations();
        await openChat(activeConvoId);
        startSyncEngine();
      }, 700);
    } catch (err) {
      showAuthError(err.message);
      if (waVerifyBtn) {
        waVerifyBtn.disabled = false;
        waVerifyBtn.textContent = "Verify & Log In";
      }
    }
  }

  function resetHomeEmailView() {
    if (emailStepInput) emailStepInput.style.display = "block";
    if (emailStepVerify) emailStepVerify.style.display = "none";
    if (homeEmailCodeInput) homeEmailCodeInput.value = "";
    if (emailSendBtn) {
      emailSendBtn.disabled = false;
      emailSendBtn.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
        </svg>
        Send Verification Code
      `;
    }
    if (emailVerifyBtn) {
      emailVerifyBtn.disabled = false;
      emailVerifyBtn.textContent = "Verify & Sign In";
    }
    if (homeEmailLiveStatus) {
      homeEmailLiveStatus.textContent = "Verification code dispatched";
      homeEmailLiveStatus.style.color = "#a78bfa";
    }
  }

  async function handleStartHomeEmailVerification() {
    const rawEmail = (homeEmailInput?.value || "").trim().toLowerCase();
    const rawUser = (homeEmailUsername?.value || "").trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!rawEmail || !emailRegex.test(rawEmail)) {
      showAuthError("Please enter a valid email address.");
      return;
    }

    hideAuthError();
    if (emailSendBtn) {
      emailSendBtn.disabled = true;
      emailSendBtn.textContent = "Sending Code...";
    }

    try {
      const res = await fetch(`/api/msg?action=email_login_start&email=${encodeURIComponent(rawEmail)}&username=${encodeURIComponent(rawUser)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to dispatch verification code.");
      }

      activeEmailAddress = rawEmail;
      activeEmailChallenge = data.challenge || "";
      if (homeEmailTargetDisplay) homeEmailTargetDisplay.textContent = rawEmail;
      if (emailStepInput) emailStepInput.style.display = "none";
      if (emailStepVerify) emailStepVerify.style.display = "block";
      if (homeEmailCodeInput) {
        homeEmailCodeInput.value = "";
        homeEmailCodeInput.focus();
      }
    } catch (err) {
      showAuthError(err.message);
      if (emailSendBtn) {
        emailSendBtn.disabled = false;
        emailSendBtn.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
          Send Verification Code
        `;
      }
    }
  }

  async function handleVerifyHomeEmailCode() {
    const codeVal = (homeEmailCodeInput?.value || "").trim();
    if (!codeVal || codeVal.length < 5) {
      showAuthError("Please enter the 6-digit verification code from your email.");
      return;
    }

    hideAuthError();
    if (emailVerifyBtn) {
      emailVerifyBtn.disabled = true;
      emailVerifyBtn.textContent = "Verifying...";
    }

    try {
      const res = await fetch(`/api/msg?action=email_login_check&email=${encodeURIComponent(activeEmailAddress)}&code=${encodeURIComponent(codeVal)}&challenge=${encodeURIComponent(activeEmailChallenge)}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Verification failed. Please check the code.");
      }

      if (homeEmailLiveStatus) {
        homeEmailLiveStatus.innerHTML = "✅ <strong>Verified! Authenticating...</strong>";
        homeEmailLiveStatus.style.color = "#34c759";
      }

      setTimeout(async () => {
        currentUser = data.user;
        sessionToken = data.token;
        localStorage.setItem("as_user", JSON.stringify(currentUser));
        localStorage.setItem("as_token", sessionToken);
        localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
        localStorage.setItem("as_msg_token", sessionToken);

        hideAuthOverlay();
        renderNavProfile();

        await loadConversations();
        await openChat(activeConvoId);
        startSyncEngine();
      }, 700);
    } catch (err) {
      showAuthError(err.message);
      if (emailVerifyBtn) {
        emailVerifyBtn.disabled = false;
        emailVerifyBtn.textContent = "Verify & Sign In";
      }
    }
  }

  if (tabLogin) tabLogin.addEventListener("click", () => showAuthOverlay("login"));
  if (tabSignup) tabSignup.addEventListener("click", () => showAuthOverlay("signup"));
  if (tabEmail) tabEmail.addEventListener("click", () => showAuthOverlay("email"));
  if (tabTelegram) tabTelegram.addEventListener("click", () => showAuthOverlay("telegram"));
  if (tabWhatsApp) tabWhatsApp.addEventListener("click", () => showAuthOverlay("whatsapp"));
  if (quickEmailLoginBtn) quickEmailLoginBtn.addEventListener("click", () => showAuthOverlay("email"));
  if (quickEmailSignupBtn) quickEmailSignupBtn.addEventListener("click", () => showAuthOverlay("email"));
  if (quickTgLoginBtn) quickTgLoginBtn.addEventListener("click", () => showAuthOverlay("telegram"));
  if (quickTgSignupBtn) quickTgSignupBtn.addEventListener("click", () => showAuthOverlay("telegram"));
  if (quickWaLoginBtn) quickWaLoginBtn.addEventListener("click", () => showAuthOverlay("whatsapp"));
  if (quickWaSignupBtn) quickWaSignupBtn.addEventListener("click", () => showAuthOverlay("whatsapp"));
  if (switchToSignupBtn) switchToSignupBtn.addEventListener("click", () => showAuthOverlay("signup"));
  if (switchToLoginBtn) switchToLoginBtn.addEventListener("click", () => showAuthOverlay("login"));
  if (switchToLoginFromTgBtn) switchToLoginFromTgBtn.addEventListener("click", () => showAuthOverlay("login"));
  if (switchToLoginFromWaBtn) switchToLoginFromWaBtn.addEventListener("click", () => showAuthOverlay("login"));
  if (switchToLoginFromEmailBtn) switchToLoginFromEmailBtn.addEventListener("click", () => showAuthOverlay("login"));

  // Invite-Only Gate Listeners
  const homeTabChoiceMembership = document.getElementById("homeTabChoiceMembership");
  const homeTabChoiceInvite = document.getElementById("homeTabChoiceInvite");
  const homeInviteMembershipBtn = document.getElementById("homeInviteMembershipBtn");
  const homeInviteKeyBtn = document.getElementById("homeInviteKeyBtn");
  const homeInviteMembershipCode = document.getElementById("homeInviteMembershipCode");
  const homeInviteKeyInput = document.getElementById("homeInviteKeyInput");
  const homeInviteMembershipForm = document.getElementById("homeInviteMembershipForm");
  const homeInviteKeyForm = document.getElementById("homeInviteKeyForm");

  if (homeTabChoiceMembership) homeTabChoiceMembership.addEventListener("click", () => switchHomeInviteChoice("membership"));
  if (homeTabChoiceInvite) homeTabChoiceInvite.addEventListener("click", () => switchHomeInviteChoice("invite"));

  if (homeInviteMembershipBtn) homeInviteMembershipBtn.addEventListener("click", () => handleHomeVerifyInvite("membership"));
  if (homeInviteMembershipForm) {
    homeInviteMembershipForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleHomeVerifyInvite("membership");
    });
  }
  if (homeInviteMembershipCode) {
    homeInviteMembershipCode.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleHomeVerifyInvite("membership");
    });
  }

  if (homeInviteKeyBtn) homeInviteKeyBtn.addEventListener("click", () => handleHomeVerifyInvite("invite"));
  if (homeInviteKeyForm) {
    homeInviteKeyForm.addEventListener("submit", (e) => {
      e.preventDefault();
      handleHomeVerifyInvite("invite");
    });
  }
  if (homeInviteKeyInput) {
    homeInviteKeyInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleHomeVerifyInvite("invite");
    });
  }

  if (emailSendBtn) emailSendBtn.addEventListener("click", handleStartHomeEmailVerification);
  if (homeEmailInput) {
    homeEmailInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleStartHomeEmailVerification();
    });
  }
  if (homeEmailUsername) {
    homeEmailUsername.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleStartHomeEmailVerification();
    });
  }
  if (emailVerifyBtn) emailVerifyBtn.addEventListener("click", handleVerifyHomeEmailCode);
  if (homeEmailCodeInput) {
    homeEmailCodeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleVerifyHomeEmailCode();
      }
    });
    homeEmailCodeInput.addEventListener("input", () => {
      const val = homeEmailCodeInput.value.trim();
      if (val.length === 6 && /^\d{6}$/.test(val)) {
        handleVerifyHomeEmailCode();
      }
    });
  }
  if (homeEmailResendBtn) homeEmailResendBtn.addEventListener("click", handleStartHomeEmailVerification);
  if (homeEmailBackBtn) {
    homeEmailBackBtn.addEventListener("click", () => {
      resetHomeEmailView();
      if (homeEmailInput) homeEmailInput.focus();
    });
  }

  if (tgStartBtn) tgStartBtn.addEventListener("click", handleStartTgVerification);
  if (tgUsername) {
    tgUsername.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleStartTgVerification();
    });
  }

  if (tgBackBtn) {
    tgBackBtn.addEventListener("click", () => {
      resetTgView();
      if (tgUsername) tgUsername.focus();
    });
  }

  if (tgCopyCodeBtn) {
    tgCopyCodeBtn.addEventListener("click", () => {
      const code = tgDisplayCode?.textContent || activeTgCode || "";
      if (!code) return;
      navigator.clipboard.writeText(code).then(() => {
        if (tgCopyBtnText) {
          const original = tgCopyBtnText.textContent;
          tgCopyBtnText.textContent = "Copied! ✓";
          setTimeout(() => {
            tgCopyBtnText.textContent = original;
          }, 2000);
        }
      }).catch(() => {});
    });
  }

  if (waStartBtn) waStartBtn.addEventListener("click", handleStartWaVerification);
  if (waPhone) {
    waPhone.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleStartWaVerification();
    });
  }
  if (waHandle) {
    waHandle.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleStartWaVerification();
    });
  }
  if (waVerifyBtn) waVerifyBtn.addEventListener("click", handleVerifyHomeWaCode);
  if (waCodeInput) {
    waCodeInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleVerifyHomeWaCode();
      }
    });
    waCodeInput.addEventListener("input", () => {
      const clean = waCodeInput.value.replace(/\D/g, "").slice(0, 6);
      if (waCodeInput.value !== clean) waCodeInput.value = clean;
      if (clean.length === 6) {
        handleVerifyHomeWaCode();
      }
    });
  }
  if (waResendBtn) waResendBtn.addEventListener("click", handleStartWaVerification);
  if (waBackBtn) {
    waBackBtn.addEventListener("click", () => {
      resetWaView();
      if (waPhone) waPhone.focus();
    });
  }

  // Password Visibility Toggle
  document.querySelectorAll(".toggle-password-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-target");
      const input = document.getElementById(targetId);
      if (!input) return;
      if (input.type === "password") {
        input.type = "text";
        btn.innerHTML = ICONS.eyeOff;
      } else {
        input.type = "password";
        btn.innerHTML = ICONS.eyeOpen;
      }
    });
  });

  // Dynamic Signup Avatar Initial Update
  function updateSignupAvatarPreview() {
    if (!signupAvatarSlot) return;
    if (signupUploadedPfp) {
      signupAvatarSlot.innerHTML = `<img class="user-avatar-img avatar-xl" src="${escapeHtml(signupUploadedPfp)}" alt="Avatar">`;
      return;
    }
    const name = (signupDisplayName?.value || signupUsername?.value || "?").trim();
    signupAvatarSlot.innerHTML = renderAvatarHtml(name, null, "avatar-xl");
  }

  if (signupUsername) {
    signupUsername.addEventListener("input", () => {
      if (!signupUploadedPfp) updateSignupAvatarPreview();
    });
  }
  if (signupDisplayName) {
    signupDisplayName.addEventListener("input", () => {
      if (!signupUploadedPfp) updateSignupAvatarPreview();
    });
  }

  if (signupAvatarUploadBtn && signupAvatarFileInput) {
    signupAvatarUploadBtn.addEventListener("click", () => signupAvatarFileInput.click());
    signupAvatarFileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result;
        signupUploadedPfp = base64;
        updateSignupAvatarPreview();

        try {
          const res = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              image: base64,
              filename: `pfp_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`,
              contentType: file.type,
              target: "msg-media-storage",
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.proxyUrl) {
              signupUploadedPfp = data.proxyUrl;
              updateSignupAvatarPreview();
            }
          }
        } catch (_) {}
      };
      reader.readAsDataURL(file);
    });
  }

  // Handle Log In
  async function handleLogin() {
    const handle = (loginUsername?.value || "").toLowerCase().replace(/[^a-z0-9_]/g, "").trim();
    const pass = loginPassword?.value || "";

    if (!handle) {
      showAuthError("Please enter your username.");
      return;
    }
    if (!pass) {
      showAuthError("Please enter your password.");
      return;
    }

    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = "Logging In...";
    hideAuthError();

    try {
      const res = await fetch("/api/msg?action=login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", username: handle, password: pass }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      currentUser = data.user;
      sessionToken = data.token;
      localStorage.setItem("as_user", JSON.stringify(currentUser));
      localStorage.setItem("as_token", sessionToken);
      localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
      localStorage.setItem("as_msg_token", sessionToken);

      hideAuthOverlay();
      renderNavProfile();

      await loadConversations();
      await openChat(activeConvoId);
      startSyncEngine();
    } catch (err) {
      showAuthError(err.message);
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.textContent = "Log In";
    }
  }

  if (loginSubmitBtn) loginSubmitBtn.addEventListener("click", handleLogin);
  if (loginPassword) {
    loginPassword.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleLogin();
    });
  }

  // Handle Sign Up (No preset avatars)
  async function handleSignup() {
    const handle = (signupUsername?.value || "").toLowerCase().replace(/[^a-z0-9_]/g, "").trim();
    const displayName = (signupDisplayName?.value || "").trim() || handle;
    const pass = signupPassword?.value || "";
    const bio = (signupBio?.value || "").trim();
    const pfp = signupUploadedPfp || null; // Null so name's initial avatar shows!

    if (!handle || handle.length < 3) {
      showAuthError("Username must be at least 3 characters (letters, numbers, underscores).");
      return;
    }
    if (!pass || pass.length < 6) {
      showAuthError("Password must be at least 6 characters.");
      return;
    }

    signupSubmitBtn.disabled = true;
    signupSubmitBtn.textContent = "Creating Account...";
    hideAuthError();

    try {
      const res = await fetch("/api/msg?action=register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          username: handle,
          password: pass,
          displayName,
          bio,
          pfp,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Registration failed");
      }

      currentUser = data.user;
      sessionToken = data.token;
      localStorage.setItem("as_user", JSON.stringify(currentUser));
      localStorage.setItem("as_token", sessionToken);
      localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
      localStorage.setItem("as_msg_token", sessionToken);

      hideAuthOverlay();
      renderNavProfile();

      await loadConversations();
      await openChat(activeConvoId);
      startSyncEngine();
    } catch (err) {
      showAuthError(err.message);
    } finally {
      signupSubmitBtn.disabled = false;
      signupSubmitBtn.textContent = "Create Account";
    }
  }

  if (signupSubmitBtn) signupSubmitBtn.addEventListener("click", handleSignup);
  if (signupPassword) {
    signupPassword.addEventListener("keydown", (e) => {
      if (e.key === "Enter") handleSignup();
    });
  }

  // Handle Log Out
  function handleLogout() {
    if (!confirm("Are you sure you want to log out of AS Messages?")) return;

    currentUser = null;
    sessionToken = null;
    localStorage.removeItem("as_user");
    localStorage.removeItem("as_token");
    localStorage.removeItem("as_msg_current_user");
    localStorage.removeItem("as_msg_token");

    stopSyncEngine();

    if (conversationList) conversationList.innerHTML = "";
    if (messagesFlow) messagesFlow.innerHTML = "";
    closeProfileModal();
    closeContactInfo();
    showAuthOverlay("login");
  }

  if (logoutBtn) logoutBtn.addEventListener("click", handleLogout);

  // ---------------------------------------------------------------------------
  // Profile Settings Modal Handlers
  // ---------------------------------------------------------------------------
  function openProfileModal() {
    if (!profileModal || !currentUser) return;
    profileModal.style.display = "flex";
    profileEditUploadedPfp = undefined;

    renderProfileEditAvatar();

    if (inputUsername) {
      inputUsername.value = currentUser.username;
      inputUsername.disabled = true;
    }
    if (inputDisplayName) inputDisplayName.value = currentUser.displayName || "";
    if (inputBio) inputBio.value = currentUser.bio || "";
    if (inputOldPassword) inputOldPassword.value = "";
    if (inputNewPassword) inputNewPassword.value = "";

    renderSettingsBlocklist();
  }

  function closeProfileModal() {
    if (profileModal) profileModal.style.display = "none";
  }

  function renderProfileEditAvatar() {
    if (!editPfpSlot || !currentUser) return;
    const currentPfp = profileEditUploadedPfp !== undefined ? profileEditUploadedPfp : currentUser.pfp;
    const name = currentUser.displayName || currentUser.username;
    editPfpSlot.innerHTML = renderAvatarHtml(name, currentPfp, "avatar-xl");

    if (removePfpBtn) {
      removePfpBtn.style.display = currentPfp ? "inline-block" : "none";
    }
  }

  if (removePfpBtn) {
    removePfpBtn.addEventListener("click", () => {
      profileEditUploadedPfp = null;
      renderProfileEditAvatar();
    });
  }

  if (uploadPfpTrigger && pfpFileInput) {
    uploadPfpTrigger.addEventListener("click", () => pfpFileInput.click());
    pfpFileInput.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = async (ev) => {
        const base64 = ev.target.result;
        profileEditUploadedPfp = base64;
        renderProfileEditAvatar();

        try {
          const res = await fetch("/api/upload", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              image: base64,
              filename: `pfp_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`,
              contentType: file.type,
              target: "msg-media-storage",
            }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.proxyUrl) {
              profileEditUploadedPfp = data.proxyUrl;
              renderProfileEditAvatar();
            }
          }
        } catch (_) {}
      };
      reader.readAsDataURL(file);
    });
  }

  async function handleSaveProfile() {
    if (!currentUser || !sessionToken) return;

    const displayName = (inputDisplayName?.value || "").trim() || currentUser.username;
    const bio = (inputBio?.value || "").trim();
    const oldPassword = inputOldPassword?.value || "";
    const newPassword = inputNewPassword?.value || "";

    if (newPassword && newPassword.length < 6) {
      alert("New password must be at least 6 characters.");
      return;
    }

    saveProfileBtn.disabled = true;
    saveProfileBtn.textContent = "Saving...";

    let finalPfp = currentUser.pfp;
    if (profileEditUploadedPfp !== undefined) {
      finalPfp = profileEditUploadedPfp === null ? "remove" : profileEditUploadedPfp;
    }

    try {
      const res = await fetch("/api/msg?action=update_profile", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          action: "update_profile",
          token: sessionToken,
          displayName,
          bio,
          pfp: finalPfp,
          oldPassword: oldPassword || undefined,
          newPassword: newPassword || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to update profile");
      }

      currentUser = data.user;
      localStorage.setItem("as_user", JSON.stringify(currentUser));
      localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));

      renderNavProfile();
      closeProfileModal();
      loadConversations();
    } catch (err) {
      alert("Could not update profile: " + err.message);
    } finally {
      saveProfileBtn.disabled = false;
      saveProfileBtn.textContent = "Save Changes";
    }
  }

  if (saveProfileBtn) saveProfileBtn.addEventListener("click", handleSaveProfile);
  if (closeProfileModalBtn) closeProfileModalBtn.addEventListener("click", closeProfileModal);
  if (userProfileChip) userProfileChip.addEventListener("click", openProfileModal);

  function renderNavProfile() {
    const railSupportBtn = document.getElementById("railSupportBtn");
    if (!currentUser) {
      if (railSupportBtn) railSupportBtn.style.display = "none";
      return;
    }
    if (railSupportBtn) railSupportBtn.style.display = "flex";
    if (navUserAvatarSlot) {
      const name = currentUser.displayName || currentUser.username;
      navUserAvatarSlot.innerHTML = renderAvatarHtml(name, currentUser.pfp, "avatar-sm");
    }
    if (navDisplayName) {
      const isOwner = (currentUser.role === "owner") || (currentUser.username && currentUser.username.toLowerCase() === "as");
      navDisplayName.innerHTML = `${escapeHtml(currentUser.displayName || currentUser.username)} ${isOwner ? renderOwnerBadgeHtml(true) : ""}`;
    }
    if (navUsername) navUsername.textContent = `@${currentUser.username}`;
  }

  // ---------------------------------------------------------------------------
  // Contact Info & Profile Sheet Modal (iOS Style with Joining Date)
  // ---------------------------------------------------------------------------
  async function openContactInfo(contactMeta) {
    if (!contactInfoModal) return;

    let target = contactMeta || activeConvoMeta;
    if (!target) return;

    contactInfoModal.style.display = "flex";

    // Immediate optimistic populate
    populateContactSheetData(target);

    // Fetch fresh user profile if direct chat to guarantee live createdAt & bio
    if (target.type === "direct" && target.handle) {
      try {
        const res = await fetch(`/api/msg?action=get_user&username=${encodeURIComponent(target.handle)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            target = {
              ...target,
              ...data.user,
              handle: data.user.username,
              name: data.user.displayName || data.user.username,
            };
            populateContactSheetData(target);
          }
        }
      } catch (_) {}
    }
  }

  function populateContactSheetData(target) {
    const isChannel = target.type === "channel" || target.id === "general";
    const name = target.name || target.handle || "User";
    const handle = target.handle || target.id || "username";
    const isSelf = currentUser && handle.toLowerCase() === currentUser.username.toLowerCase();

    // Render Avatar / Initial
    if (contactSheetAvatarSlot) {
      contactSheetAvatarSlot.innerHTML = renderAvatarHtml(name, target.pfp, "avatar-xl");
    }



    // Owner detection
    const isOwner = (target.role === "owner") || (handle.toLowerCase() === "as");
    if (isOwner) {
      target.role = "owner";
      target.verified = true;
      target.createdAt = 633830400000;
    }

    if (contactSheetHero) {
      if (isOwner) contactSheetHero.classList.add("is-owner");
      else contactSheetHero.classList.remove("is-owner");
    }

    // Name & Verified & Owner Badge
    if (contactSheetName) contactSheetName.textContent = name;
    if (contactSheetVerified) contactSheetVerified.style.display = (target.verified || isOwner) ? "inline-flex" : "none";
    if (contactSheetOwnerBadge) contactSheetOwnerBadge.style.display = isOwner ? "inline-flex" : "none";

    // Handle
    if (contactSheetHandle) contactSheetHandle.textContent = `@${handle}`;
    if (copyContactHandleBtn) {
      copyContactHandleBtn.onclick = () => {
        navigator.clipboard.writeText(`@${handle}`);
        if (copyHandleText) copyHandleText.textContent = "Copied!";
        setTimeout(() => {
          if (copyHandleText) copyHandleText.textContent = "Copy";
        }, 1800);
      };
    }



    // Joining Date
    if (contactSheetJoinDate) {
      contactSheetJoinDate.textContent = formatJoinDate(target.createdAt);
    }

    // About / Bio
    if (contactSheetBio) {
      contactSheetBio.textContent = target.bio || (isChannel ? "AS Cloud Public Community Room" : "Available on AS Messages");
    }

    // Action buttons
    if (contactSheetActions) {
      if (isSelf) {
        contactSheetActions.innerHTML = `
          <button class="modal-primary-btn" id="sheetEditProfileBtn" type="button">Edit Profile</button>
          <button class="modal-secondary-btn" id="sheetLogoutBtn" type="button">Log Out</button>
        `;
        const editBtn = document.getElementById("sheetEditProfileBtn");
        const outBtn = document.getElementById("sheetLogoutBtn");
        if (editBtn) editBtn.onclick = () => { closeContactInfo(); openProfileModal(); };
        if (outBtn) outBtn.onclick = () => { closeContactInfo(); handleLogout(); };
      } else {
        const cleanTarget = handle.toLowerCase();
        const isBlocked = Array.isArray(currentUser?.blockedUsers) && currentUser.blockedUsers.includes(cleanTarget);
        contactSheetActions.innerHTML = `
          <button class="modal-primary-btn" id="sheetDirectMsgBtn" type="button">Message</button>
          <button class="modal-secondary-btn" id="sheetCloseBtn" type="button">Done</button>
          ${!isChannel ? `
            <button id="sheetBlockBtn" class="sheet-block-btn ${isBlocked ? "unblock" : "block"}" type="button">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>
              </svg>
              <span>${isBlocked ? `Unblock @${handle}` : `Block @${handle}`}</span>
            </button>
          ` : ""}
        `;
        const msgBtn = document.getElementById("sheetDirectMsgBtn");
        const doneBtn = document.getElementById("sheetCloseBtn");
        const blockBtn = document.getElementById("sheetBlockBtn");
        if (msgBtn) msgBtn.onclick = () => {
          closeContactInfo();
          if (activeConvoId !== target.id) {
            startDirectChat(handle, name, target.pfp);
          }
        };
        if (doneBtn) doneBtn.onclick = closeContactInfo;
        if (blockBtn) blockBtn.onclick = () => toggleBlockUser(handle);
      }
    }
  }

  function closeContactInfo() {
    if (contactInfoModal) contactInfoModal.style.display = "none";
  }

  if (closeContactInfoBtn) closeContactInfoBtn.addEventListener("click", closeContactInfo);
  if (chatHeaderProfile) chatHeaderProfile.addEventListener("click", () => openContactInfo(activeConvoMeta));
  if (openContactInfoBtn) openContactInfoBtn.addEventListener("click", () => openContactInfo(activeConvoMeta));

  // ---------------------------------------------------------------------------
  // Load Conversations List
  // ---------------------------------------------------------------------------
  function mergeConversations(serverConvos) {
    const map = new Map();
    // 1. Preserve all existing local conversations
    for (const c of conversations) {
      if (c && c.id) map.set(c.id, c);
    }
    // 2. Merge server conversations
    if (Array.isArray(serverConvos)) {
      for (const sc of serverConvos) {
        if (!sc || !sc.id) continue;
        const local = map.get(sc.id);
        if (!local) {
          map.set(sc.id, sc);
        } else {
          const localTime = local.lastMessage?.time || 0;
          const serverTime = sc.lastMessage?.time || 0;
          if (serverTime >= localTime) {
            map.set(sc.id, { ...local, ...sc });
          } else {
            map.set(sc.id, { ...sc, lastMessage: local.lastMessage });
          }
        }
      }
    }
    conversations = Array.from(map.values()).sort((a, b) => {
      const tA = a.lastMessage?.time || 0;
      const tB = b.lastMessage?.time || 0;
      return tB - tA;
    });
    saveLocalConvos();
    renderConversationList();
  }

  function updateLocalConversationPreview(chatId, lastMsg, contactMeta = null) {
    if (!chatId) return;
    let found = conversations.find(c => c.id === chatId);
    const meta = contactMeta || activeConvoMeta;
    if (found) {
      found.lastMessage = lastMsg;
      if (meta && meta.name) found.name = meta.name;
      if (meta && meta.pfp) found.pfp = meta.pfp;
      conversations = [found, ...conversations.filter(c => c.id !== chatId)];
    } else if (meta) {
      found = {
        id: chatId,
        type: meta.type || (chatId.startsWith("dm_") ? "direct" : "channel"),
        handle: meta.handle || meta.id,
        name: meta.name || meta.handle || meta.id,
        pfp: meta.pfp || null,
        verified: !!meta.verified,
        lastMessage: lastMsg,
        unread: 0,
      };
      conversations = [found, ...conversations];
    }
    saveLocalConvos();
    renderConversationList();
  }

  async function loadConversations() {
    if (!currentUser) return;
    try {
      const res = await fetch(`/api/msg?action=get_conversations&username=${encodeURIComponent(currentUser.username)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.conversations)) {
          mergeConversations(data.conversations);
        }
      }
    } catch (err) {
      console.warn("Error background loading conversations:", err);
    }
  }

  function renderConversationList() {
    if (!conversationList) return;

    if (conversations.length === 0) {
      conversationList.innerHTML = `
        <div class="empty-state-card" style="padding: 30px 20px; text-align: center; color: var(--text-secondary);">
          <div style="width: 44px; height: 44px; border-radius: 50%; background: rgba(255,255,255,0.06); display: flex; align-items: center; justify-content: center; margin: 0 auto 12px; color: var(--accent-blue);">
            ${ICONS.userPlus}
          </div>
          <div style="font-size: 14px; font-weight: 600; color: #fff; margin-bottom: 6px;">No chats yet</div>
          <div style="font-size: 12px; line-height: 1.4; margin-bottom: 16px;">Search any @username to start a direct message or join Global Lounge.</div>
          <button class="modal-primary-btn" id="emptyStartChatBtn" type="button" style="padding: 8px 16px; font-size: 12px;">Start New Chat</button>
        </div>
      `;
      const btn = document.getElementById("emptyStartChatBtn");
      if (btn) btn.addEventListener("click", openNewChatModal);
      return;
    }

    conversationList.innerHTML = conversations.map((c) => {
      const isActive = c.id === activeConvoId;
      const lastMsg = c.lastMessage;
      let previewText = "No messages yet";
      if (lastMsg) {
        if (lastMsg.mediaType === "image") previewText = "Photo attachment";
        else if (lastMsg.mediaType === "audio") previewText = "Voice note";
        else previewText = lastMsg.text || "";
      }

      const timeStr = lastMsg?.time ? formatWhatsAppDate(lastMsg.time) : "";
      const isUnread = (c.unread || 0) > 0;
      const avatarHtml = renderAvatarHtml(c.name || c.handle, c.pfp, "avatar-lg");

      return `
        <div class="convo-item ${isActive ? "active" : ""} ${isUnread ? "unread" : ""}" data-id="${c.id}">
          <div class="convo-pfp-wrap">
            ${avatarHtml}
          </div>
          <div class="convo-meta">
            <div class="convo-row-top">
              <span class="convo-name">${escapeHtml(c.name || c.handle)}</span>
              ${(c.verified || c.role === "owner" || (c.handle && c.handle.toLowerCase() === "as")) ? `<span class="verified-glyph">${ICONS.verified}</span>` : ""}
              ${(c.role === "owner" || (c.handle && c.handle.toLowerCase() === "as")) ? renderOwnerBadgeHtml(true) : ""}
              <span class="convo-time">${timeStr}</span>
            </div>
            <div class="convo-row-bot">
              <span class="convo-snippet">${escapeHtml(previewText)}</span>
              ${isUnread ? `<span class="convo-unread-pill">${c.unread}</span>` : ""}
            </div>
          </div>
        </div>
      `;
    }).join("");

    conversationList.querySelectorAll(".convo-item").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-id");
        openChat(id);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Open and Switch Active Chat
  // ---------------------------------------------------------------------------
  async function openChat(chatId, newContactMeta = null) {
    const sessionToken = ++chatSessionCounter;
    activeConvoId = chatId;

    let meta = conversations.find((c) => c.id === chatId) || newContactMeta;
    if (!meta && chatId === "general") {
      meta = {
        id: "general",
        type: "channel",
        handle: "general",
        name: "Global Lounge",
        pfp: null,
        verified: true,
        createdAt: 1788880000000,
        bio: "The public lounge for all AS Cloud community members.",
      };
    } else if (!meta) {
      meta = {
        id: chatId,
        type: "direct",
        handle: chatId.replace("dm_", "").replace("__", " & "),
        name: chatId,
        pfp: null,
        createdAt: Date.now(),
        bio: "Available on AS Messages",
      };
    }
    activeConvoMeta = meta;

    // Abort pending long-poll for prior chat so new chat connects immediately
    if (longPollAbortCtrl) {
      try { longPollAbortCtrl.abort(); } catch (_) {}
    }

    cancelReply();
    updateComposerBlockedState();

    // Render active contact avatar in header
    if (activeContactAvatarSlot) {
      activeContactAvatarSlot.innerHTML = renderAvatarHtml(meta.name || meta.handle, meta.pfp, "avatar-md");
    }
    const isOwner = (meta.role === "owner") || (meta.handle && meta.handle.toLowerCase() === "as");
    if (isOwner) {
      meta.role = "owner";
      meta.verified = true;
      meta.createdAt = 633830400000;
    }

    if (activeContactName) activeContactName.textContent = meta.name || meta.handle;
    if (activeContactHandle) activeContactHandle.textContent = `@${meta.handle || meta.id}`;
    if (activeVerifiedBadge) activeVerifiedBadge.style.display = (meta.verified || isOwner) ? "inline-flex" : "none";
    if (activeOwnerBadge) activeOwnerBadge.style.display = isOwner ? "inline-flex" : "none";

    if (window.innerWidth <= 768 && msgWorkspace) {
      msgWorkspace.classList.add("mobile-chat-open");
      msgWorkspace.classList.add("chat-open");
    }

    renderConversationList();

    // FAST 0ms LOCAL MESSAGE RENDERING
    loadedMessageIds.clear();
    lastMessageTimestamp = 0;
    
    const localMsgs = loadLocalChatMessages(chatId);
    if (messagesFlow) {
      messagesFlow.innerHTML = "";
      messagesFlow.classList.remove("chat-fade-in");
      void messagesFlow.offsetWidth; // Trigger reflow for smooth iOS fade-in transition
      messagesFlow.classList.add("chat-fade-in");

      if (localMsgs.length > 0) {
        localMsgs.forEach((msg) => renderMessage(msg, false));
        scrollToBottom();
      } else {
        messagesFlow.innerHTML = renderLoadingSkeleton();
      }
    }

    await loadChatHistory(chatId, sessionToken);

    if (activeConvoId === chatId && messageTextInput) messageTextInput.focus();

    if (currentUser) {
      try {
        fetch("/api/msg?action=mark_read", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chatId, username: currentUser.username }),
        });
      } catch (_) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Load Messages for Active Chat
  // ---------------------------------------------------------------------------
  async function loadChatHistory(chatId, sessionToken) {
    try {
      const res = await fetch(`/api/msg?action=get_messages&chatId=${encodeURIComponent(chatId)}`);
      if (!res.ok) return;
      const data = await res.json();
      const messages = data.messages || [];

      if (messages.length > 0) {
        saveLocalChatMessages(chatId, messages);
      }

      // STRICT CHAT GUARD: If user switched chats while fetching, discard DOM update
      if (activeConvoId !== chatId || sessionToken !== chatSessionCounter) return;

      const skeleton = messagesFlow ? messagesFlow.querySelector(".chat-loading-skeleton") : null;
      if (skeleton) {
        skeleton.remove();
      }

      if (messages.length === 0 && (!messagesFlow.children || messagesFlow.children.length === 0)) {
        messagesFlow.innerHTML = `
          <div style="text-align:center; padding: 40px 20px; color: var(--text-secondary); animation: chatFadeIn 0.2s ease;">
            <div style="font-size: 13px; font-weight: 500; color: var(--text-primary); margin-bottom: 4px;">No messages here yet</div>
            <div style="font-size: 12px;">Say hello to start the conversation over AS Cloud!</div>
          </div>
        `;
      } else {
        messages.forEach((msg) => {
          renderMessage({ ...msg, chatId }, false);
        });
      }

      scrollToBottom();
    } catch (err) {
      console.warn("Error background loading chat history:", err);
    }
  }

  // ---------------------------------------------------------------------------
  // Render Individual Message
  // ---------------------------------------------------------------------------
  function renderMessage(m, animate = true) {
    if (!messagesFlow || !m || !m.id) return;

    // STRICT CHAT ISOLATION GUARD 1: Message must belong to activeConvoId
    if (m.chatId && activeConvoId && m.chatId !== activeConvoId) {
      return;
    }

    // STRICT CHAT ISOLATION GUARD 2: In direct chats, verify sender and recipient belong to active DM pair
    if (activeConvoMeta && activeConvoMeta.type === "direct" && currentUser) {
      const partner = (activeConvoMeta.handle || activeConvoMeta.name || "").toLowerCase();
      const me = currentUser.username.toLowerCase();
      const s = (m.sender || "").toLowerCase();
      const r = (m.recipient || "").toLowerCase();
      if (s && r && !((s === me && r === partner) || (s === partner && r === me))) {
        return;
      }
    }

    if (loadedMessageIds.has(m.id) || document.getElementById(m.id)) return;

    // Remove loading skeleton if present
    const skeleton = messagesFlow.querySelector(".chat-loading-skeleton");
    if (skeleton) skeleton.remove();

    // Check for duplicate optimistic / in-flight messages from the same sender
    if (currentUser && m.sender && m.sender.toLowerCase() === currentUser.username.toLowerCase()) {
      const existingRows = messagesFlow.querySelectorAll(".msg-row.outgoing");
      for (const row of existingRows) {
        if (row.id === m.id) return;
        const rowText = row.querySelector(".msg-text-content")?.textContent || "";
        const rowTime = parseInt(row.dataset.timestamp || "0", 10);
        if (rowText && rowText === (m.text || "").trim() && Math.abs((m.timestamp || Date.now()) - rowTime) < 3500) {
          row.id = m.id;
          loadedMessageIds.add(m.id);
          const receipt = row.querySelector(".msg-receipt-icon");
          if (receipt) receipt.innerHTML = ICONS.checkDouble;
          return;
        }
      }
    }

    loadedMessageIds.add(m.id);

    if (m.timestamp > lastMessageTimestamp) {
      lastMessageTimestamp = m.timestamp;
    }

    const isOut = currentUser && m.sender.toLowerCase() === currentUser.username.toLowerCase();
    const isChannel = activeConvoMeta && activeConvoMeta.type === "channel";
    const showAvatar = !isOut && isChannel;
    const showSenderName = !isOut && isChannel;
    const senderName = m.senderName || m.sender;
    const senderColor = getSenderColor(m.sender);

    let replyQuoteHtml = "";
    if (m.replyTo && m.replyTo.id) {
      const qSender = escapeHtml(m.replyTo.senderName || m.replyTo.sender || "User");
      let qSnippet = m.replyTo.text || "";
      if (!qSnippet && m.replyTo.mediaType === "image") qSnippet = "Photo";
      else if (!qSnippet && m.replyTo.mediaType === "audio") qSnippet = "Voice note";
      else if (!qSnippet && m.replyTo.mediaType === "file") qSnippet = "Attachment";

      replyQuoteHtml = `
        <div class="msg-reply-quote" data-target-id="${escapeHtml(m.replyTo.id)}" title="Click to view quoted message">
          <div class="reply-quote-content">
            <span class="reply-quote-sender">${qSender}</span>
            <span class="reply-quote-text">${escapeHtml(qSnippet || "Message")}</span>
          </div>
        </div>
      `;
    }

    let bodyContent = "";

    if (m.mediaType === "image" && m.mediaUrl) {
      bodyContent += `
        <div class="msg-media-photo" data-url="${escapeHtml(m.mediaUrl)}" data-caption="${escapeHtml(m.text || "")}">
          <img src="${escapeHtml(m.mediaUrl)}" alt="Attached Image" loading="lazy">
        </div>
      `;
    }

    if (m.mediaType === "audio" && m.mediaUrl) {
      bodyContent += `
        <div class="voice-note-card" data-audio="${escapeHtml(m.mediaUrl)}">
          <button class="vn-play-btn" type="button" aria-label="Play Voice Note">${ICONS.play}</button>
          <div class="vn-waveform">
            <span class="vn-bar" style="height: 8px;"></span>
            <span class="vn-bar" style="height: 14px;"></span>
            <span class="vn-bar" style="height: 20px;"></span>
            <span class="vn-bar" style="height: 10px;"></span>
            <span class="vn-bar" style="height: 16px;"></span>
            <span class="vn-bar" style="height: 12px;"></span>
            <span class="vn-bar" style="height: 18px;"></span>
            <span class="vn-bar" style="height: 9px;"></span>
          </div>
          <span class="vn-time">${escapeHtml(m.duration || "0:04")}</span>
          <audio src="${escapeHtml(m.mediaUrl)}" preload="metadata" style="display: none;"></audio>
        </div>
      `;
    }

    if (m.text) {
      bodyContent += `<div class="msg-text-content">${escapeHtml(m.text)}</div>`;
    }

    const timeStr = formatTime(m.timestamp || Date.now());

    let receiptHtml = "";
    if (isOut) {
      if (m.status === "read") {
        receiptHtml = `<span class="msg-receipt-icon read" title="Read" style="color: #00d2ff;">${ICONS.checkDouble}</span>`;
      } else if (m.status === "delivered") {
        receiptHtml = `<span class="msg-receipt-icon" title="Delivered">${ICONS.checkDouble}</span>`;
      } else {
        receiptHtml = `<span class="msg-receipt-icon" title="Sent">${ICONS.checkSingle}</span>`;
      }
    }

    const avatarHtml = showAvatar ? renderAvatarHtml(senderName, m.senderPfp, "avatar-xs", "msg-bubble-avatar") : "";
    const replyBtnHtml = `<button class="msg-reply-trigger-btn" type="button" title="Reply to message" data-id="${m.id}">${ICONS.reply}</button>`;

    // Load saved reactions for message
    const msgReactions = getMessageReactions(m.id);
    let reactionBadgeHtml = "";
    if (msgReactions && msgReactions.length > 0) {
      reactionBadgeHtml = `
        <div class="msg-reaction-container" data-msg-id="${m.id}">
          ${msgReactions.map(r => `<span class="reaction-mini-icon">${renderReactionIconHtml(r)}</span>`).join("")}
          ${msgReactions.length > 1 ? `<span class="reaction-count">${msgReactions.length}</span>` : ""}
        </div>
      `;
    }

    const html = `
      <div class="msg-row ${isOut ? "outgoing" : "incoming"} ${isChannel ? "channel-row" : "direct-row"} ${animate ? "animate-in" : ""}" id="${m.id}" data-timestamp="${m.timestamp || Date.now()}">
        <div class="swipe-reply-cue" aria-hidden="true">
          ${ICONS.reply}
        </div>
        ${avatarHtml}
        <div class="msg-bubble-content">
          ${replyBtnHtml}
          <div class="msg-bubble">
            ${showSenderName ? `<div class="msg-sender-name" style="color: ${senderColor};">${escapeHtml(senderName)}</div>` : ""}
            ${replyQuoteHtml}
            <div class="msg-text">${bodyContent}</div>
            <div class="msg-footer">
              <span class="msg-timestamp">${timeStr}</span>
              ${receiptHtml}
            </div>
            ${reactionBadgeHtml}
          </div>
        </div>
      </div>
    `;

    messagesFlow.insertAdjacentHTML("beforeend", html);
    bindMessageInteractions();
  }

  function bindMessageInteractions() {
    // Attach iOS Swipe-To-Reply, Long-Press Context Menu, and Double-Tap gestures to all message rows
    document.querySelectorAll(".msg-row:not([data-ios-bound])").forEach(attachIosMessageGestures);

    // Reply Action Trigger Button
    document.querySelectorAll(".msg-reply-trigger-btn:not([data-bound])").forEach((btn) => {
      btn.setAttribute("data-bound", "true");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.getAttribute("data-id");
        const row = document.getElementById(id);
        if (!row) return;

        const isRowOut = row.classList.contains("outgoing");
        const sName = row.querySelector(".msg-sender-name")?.textContent || (isRowOut ? (currentUser?.displayName || currentUser?.username) : (activeConvoMeta?.name || activeConvoMeta?.handle || "Contact"));
        const txt = row.querySelector(".msg-text-content")?.textContent || "";
        const isImg = !!row.querySelector(".msg-media-photo");
        const isAudio = !!row.querySelector(".voice-note-card");

        startReplyToMessage({
          id,
          sender: isRowOut ? currentUser.username : (activeConvoMeta?.handle || "contact"),
          senderName: sName,
          text: txt,
          mediaType: isImg ? "image" : (isAudio ? "audio" : null),
        });
      });
    });

    // Quoted Message Click (Scroll to Quote)
    document.querySelectorAll(".msg-reply-quote:not([data-bound])").forEach((quote) => {
      quote.setAttribute("data-bound", "true");
      quote.addEventListener("click", (e) => {
        e.stopPropagation();
        const targetId = quote.getAttribute("data-target-id");
        if (!targetId) return;
        const targetEl = document.getElementById(targetId);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
          targetEl.classList.remove("msg-highlight-pulse");
          void targetEl.offsetWidth;
          targetEl.classList.add("msg-highlight-pulse");
          setTimeout(() => targetEl.classList.remove("msg-highlight-pulse"), 1500);
        }
      });
    });

    document.querySelectorAll(".msg-media-photo:not([data-bound])").forEach((el) => {
      el.setAttribute("data-bound", "true");
      el.addEventListener("click", () => {
        const url = el.getAttribute("data-url");
        const caption = el.getAttribute("data-caption");
        if (lightboxImage) lightboxImage.src = url;
        if (lightboxCaption) lightboxCaption.textContent = caption || "";
        if (mediaLightbox) mediaLightbox.style.display = "flex";
      });
    });

    document.querySelectorAll(".voice-note-card:not([data-bound])").forEach((card) => {
      card.setAttribute("data-bound", "true");
      const btn = card.querySelector(".vn-play-btn");
      const audio = card.querySelector("audio");
      const bars = card.querySelectorAll(".vn-bar");
      const timeSpan = card.querySelector(".vn-time");

      if (!btn || !audio) return;

      btn.addEventListener("click", () => {
        if (audio.paused) {
          document.querySelectorAll("audio").forEach((a) => {
            if (a !== audio) {
              a.pause();
              a.currentTime = 0;
            }
          });
          audio.play();
          btn.innerHTML = ICONS.pause;
          bars.forEach((b) => b.classList.add("playing"));
        } else {
          audio.pause();
          btn.innerHTML = ICONS.play;
          bars.forEach((b) => b.classList.remove("playing"));
        }
      });

      audio.addEventListener("ended", () => {
        btn.innerHTML = ICONS.play;
        bars.forEach((b) => b.classList.remove("playing"));
      });

      audio.addEventListener("timeupdate", () => {
        if (audio.duration) {
          const rem = Math.max(0, audio.duration - audio.currentTime);
          const mins = Math.floor(rem / 60);
          const secs = Math.floor(rem % 60).toString().padStart(2, "0");
          if (timeSpan) timeSpan.textContent = `${mins}:${secs}`;
        }
      });
    });
  }

  function scrollToBottom() {
    if (!chatMessagesContainer) return;
    requestAnimationFrame(() => {
      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    });
  }

  if (scrollBottomBtn && chatMessagesContainer) {
    chatMessagesContainer.addEventListener("scroll", () => {
      const distFromBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.scrollTop - chatMessagesContainer.clientHeight;
      scrollBottomBtn.style.display = distFromBottom > 160 ? "flex" : "none";
    });
    scrollBottomBtn.addEventListener("click", scrollToBottom);
  }

  // ---------------------------------------------------------------------------
  // Message Reply Helpers
  // ---------------------------------------------------------------------------
  function startReplyToMessage(info) {
    activeReply = info;
    if (replyBannerTitle) replyBannerTitle.textContent = `Replying to ${info.senderName || info.sender}`;
    let preview = info.text || "";
    if (!preview && info.mediaType === "image") preview = "Photo";
    else if (!preview && info.mediaType === "audio") preview = "Voice note";
    else if (!preview && info.mediaType === "file") preview = "Attachment";
    if (replyBannerSnippet) replyBannerSnippet.textContent = preview || "Message";
    if (composerReplyBanner) composerReplyBanner.style.display = "flex";
    if (messageTextInput) messageTextInput.focus();
  }

  function cancelReply() {
    activeReply = null;
    if (composerReplyBanner) composerReplyBanner.style.display = "none";
  }

  if (closeReplyBannerBtn) closeReplyBannerBtn.addEventListener("click", cancelReply);

  // ---------------------------------------------------------------------------
  // Send Message (Optimistic Instant Delivery with Reply & Block Support)
  // ---------------------------------------------------------------------------
  async function handleSendMessage(text = "", media = null) {
    if (!text.trim() && !media) return;
    if (!currentUser) {
      showAuthOverlay("login");
      return;
    }

    const targetChatId = activeConvoId;
    const targetMeta = activeConvoMeta;
    if (!targetChatId) return;

    const currentReply = activeReply;
    cancelReply();

    const cleanText = text.trim();
    if (messageTextInput) {
      messageTextInput.value = "";
      autoResizeTextarea();
    }

    const clientMsgId = `m_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const optimisticMsg = {
      id: clientMsgId,
      chatId: targetChatId,
      sender: currentUser.username,
      senderName: currentUser.displayName || currentUser.username,
      senderPfp: currentUser.pfp,
      recipient: targetMeta?.type === "direct" ? targetMeta.handle : null,
      text: cleanText,
      mediaType: media ? media.type : null,
      mediaUrl: media ? media.url : null,
      duration: media ? media.duration : null,
      replyTo: currentReply ? { ...currentReply } : null,
      timestamp: Date.now(),
      status: "sent",
    };

    if (activeConvoId === targetChatId) {
      renderMessage(optimisticMsg, true);
      scrollToBottom();
      playChime("sent");
    }

    // Persist immediately to target chat local cache
    appendLocalChatMessage(targetChatId, optimisticMsg);

    // Cross-tab real-time dispatch
    broadcastRealtimeEvent({
      type: "new_message",
      chatId: targetChatId,
      message: optimisticMsg,
    });

    try {
      const res = await fetch("/api/msg?action=send_message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_message",
          id: clientMsgId,
          chatId: targetChatId,
          sender: currentUser.username,
          recipient: targetMeta?.type === "direct" ? targetMeta.handle : null,
          text: cleanText,
          mediaType: media ? media.type : null,
          mediaUrl: media ? media.url : null,
          duration: media ? media.duration : null,
          replyTo: currentReply ? { ...currentReply } : null,
        }),
      });

      if (res.status === 403) {
        const errData = await res.json().catch(() => ({}));
        const row = document.getElementById(clientMsgId);
        if (row) {
          const footer = row.querySelector(".msg-footer");
          if (footer) footer.innerHTML += `<span style="color: #ff453a; font-size: 11px; margin-left: 6px;">Not delivered</span>`;
        }
        alert(errData.error || "Cannot send message. This user is blocked.");
        return;
      }

      if (res.ok) {
        const data = await res.json();
        const serverMsg = data.message;
        const targetId = serverMsg?.id || clientMsgId;
        loadedMessageIds.add(targetId);
        const row = document.getElementById(clientMsgId) || document.getElementById(targetId);
        if (row) {
          row.id = targetId;
          const receipt = row.querySelector(".msg-receipt-icon");
          if (receipt) receipt.innerHTML = ICONS.checkDouble;
        }
      }
      updateLocalConversationPreview(activeConvoId, {
        id: clientMsgId,
        text: cleanText,
        sender: currentUser.username,
        time: Date.now(),
        status: "sent",
        mediaType: media ? media.type : null,
      });
      loadConversations();
    } catch (err) {
      console.error("Error sending message:", err);
    }
  }

  if (sendMessageBtn && messageTextInput) {
    sendMessageBtn.addEventListener("click", () => handleSendMessage(messageTextInput.value));
    messageTextInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        handleSendMessage(messageTextInput.value);
      }
    });
  }

  function autoResizeTextarea() {
    if (!messageTextInput) return;
    messageTextInput.style.height = "auto";
    messageTextInput.style.height = `${Math.min(messageTextInput.scrollHeight, 140)}px`;
  }
  if (messageTextInput) messageTextInput.addEventListener("input", autoResizeTextarea);

  // ---------------------------------------------------------------------------
  // Media Attachments & Preview with Optional Caption
  // ---------------------------------------------------------------------------
  let pendingMediaUpload = null;

  function formatBytes(bytes) {
    if (!bytes || bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
  }

  function closeMediaPreviewModal() {
    pendingMediaUpload = null;
    if (mediaPreviewModal) mediaPreviewModal.style.display = "none";
    if (mediaPreviewImage) mediaPreviewImage.src = "";
    if (mediaFileInput) mediaFileInput.value = "";
    if (sendMediaBtnText) sendMediaBtnText.textContent = "Send Media";
    if (sendMediaPreviewBtn) sendMediaPreviewBtn.disabled = false;
  }

  async function sendPendingMedia() {
    if (!pendingMediaUpload) return;
    const { file, base64, isImg } = pendingMediaUpload;
    const caption = (mediaPreviewCaption ? mediaPreviewCaption.value : "").trim();

    if (sendMediaBtnText) {
      sendMediaBtnText.innerHTML = `
        <svg class="smooth-spinner" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="32" stroke-dashoffset="12" style="margin-right: 6px; width: 14px; height: 14px;">
          <circle cx="12" cy="12" r="10" stroke-width="2.5"></circle>
        </svg>
        <span>Uploading...</span>
      `;
    }
    if (sendMediaPreviewBtn) sendMediaPreviewBtn.disabled = true;

    let cdnUrl = base64;
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: base64,
          filename: `msg_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`,
          contentType: file.type,
          target: "msg-media-storage",
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.proxyUrl) cdnUrl = data.proxyUrl;
      }
    } catch (_) {}

    closeMediaPreviewModal();

    handleSendMessage(caption, {
      type: isImg ? "image" : "file",
      url: cdnUrl,
    });
  }

  if (attachMediaBtn && mediaFileInput) {
    attachMediaBtn.addEventListener("click", () => mediaFileInput.click());
    mediaFileInput.addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const isImg = file.type.startsWith("image/");
      const reader = new FileReader();

      reader.onload = (ev) => {
        const base64 = ev.target.result;
        pendingMediaUpload = { file, base64, isImg };

        if (isImg) {
          if (mediaPreviewImage) {
            mediaPreviewImage.src = base64;
            mediaPreviewImage.style.display = "block";
          }
          if (mediaPreviewFileInfo) mediaPreviewFileInfo.style.display = "none";
        } else {
          if (mediaPreviewImage) mediaPreviewImage.style.display = "none";
          if (mediaPreviewFileInfo) {
            mediaPreviewFileInfo.style.display = "flex";
            if (mediaPreviewFileName) mediaPreviewFileName.textContent = file.name;
            if (mediaPreviewFileSize) mediaPreviewFileSize.textContent = formatBytes(file.size);
          }
        }

        if (mediaPreviewCaption) mediaPreviewCaption.value = "";
        if (mediaPreviewModal) mediaPreviewModal.style.display = "flex";
        if (mediaPreviewCaption) mediaPreviewCaption.focus();
      };
      reader.readAsDataURL(file);
    });
  }

  if (sendMediaPreviewBtn) sendMediaPreviewBtn.addEventListener("click", sendPendingMedia);
  if (cancelMediaPreviewBtn) cancelMediaPreviewBtn.addEventListener("click", closeMediaPreviewModal);
  if (discardMediaBtn) discardMediaBtn.addEventListener("click", closeMediaPreviewModal);
  if (mediaPreviewCaption) {
    mediaPreviewCaption.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        sendPendingMedia();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Voice Note Recorder
  // ---------------------------------------------------------------------------
  let mediaRecorder = null;
  let audioChunks = [];
  let recordTimer = null;
  let recordSeconds = 0;

  if (voiceRecordBtn && recordingLiveBar) {
    voiceRecordBtn.addEventListener("click", async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);

        mediaRecorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunks.push(e.data);
        };

        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunks, { type: "audio/webm" });
          const mins = Math.floor(recordSeconds / 60);
          const secs = (recordSeconds % 60).toString().padStart(2, "0");
          const durStr = `${mins}:${secs}`;

          const reader = new FileReader();
          reader.onload = async () => {
            const base64Audio = reader.result;
            handleSendMessage("", {
              type: "audio",
              url: base64Audio,
              duration: durStr,
            });
          };
          reader.readAsDataURL(audioBlob);
          stream.getTracks().forEach((t) => t.stop());
        };

        mediaRecorder.start();
        recordingLiveBar.style.display = "flex";
        recordSeconds = 0;
        if (recordingTime) recordingTime.textContent = "0:00";
        recordTimer = setInterval(() => {
          recordSeconds++;
          const mins = Math.floor(recordSeconds / 60);
          const secs = (recordSeconds % 60).toString().padStart(2, "0");
          if (recordingTime) recordingTime.textContent = `${mins}:${secs}`;
        }, 1000);
      } catch (err) {
        alert("Microphone access denied or unavailable.");
      }
    });

    if (cancelRecordBtn) {
      cancelRecordBtn.addEventListener("click", () => {
        clearInterval(recordTimer);
        if (mediaRecorder && mediaRecorder.state !== "inactive") {
          mediaRecorder.onstop = null;
          mediaRecorder.stop();
        }
        recordingLiveBar.style.display = "none";
      });
    }

    if (sendRecordBtn) {
      sendRecordBtn.addEventListener("click", () => {
        clearInterval(recordTimer);
        if (mediaRecorder && mediaRecorder.state !== "inactive") {
          mediaRecorder.stop();
        }
        recordingLiveBar.style.display = "none";
      });
    }
  }

  // ---------------------------------------------------------------------------
  // Real-Time Live Long-Polling & Instant Cross-Tab Broadcast Engine
  // ---------------------------------------------------------------------------
  const realtimeChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("as_messages_realtime_v1") : null;

  function broadcastRealtimeEvent(event) {
    try {
      if (realtimeChannel) realtimeChannel.postMessage(event);
      localStorage.setItem("as_msg_realtime_ping", JSON.stringify({ ...event, _t: Date.now() }));
    } catch (_) {}
  }

  function handleIncomingRealtimeEvent(data) {
    if (!data || !currentUser) return;
    if (data.type === "new_message" && data.message) {
      const m = data.message;
      const eventChatId = data.chatId || m.chatId;

      // Always save to the relevant chat's cache
      if (eventChatId) {
        appendLocalChatMessage(eventChatId, { ...m, chatId: eventChatId });
      }

      // STRICT CHAT GUARD: Only render if this message belongs to the currently active conversation
      if (eventChatId && activeConvoId && eventChatId === activeConvoId) {
        if (!loadedMessageIds.has(m.id) && !document.getElementById(m.id)) {
          renderMessage(m, true);
          if (m.sender.toLowerCase() !== currentUser.username.toLowerCase()) {
            playChime("received");
            if (chatMessagesContainer) {
              const distFromBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.scrollTop - chatMessagesContainer.clientHeight;
              if (distFromBottom < 220) {
                scrollToBottom();
              }
            }
            fetch("/api/msg?action=mark_read", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chatId: activeConvoId, username: currentUser.username }),
            });
          }
        }
      }
      loadConversations();
    }
  }

  if (realtimeChannel) {
    realtimeChannel.onmessage = (ev) => handleIncomingRealtimeEvent(ev.data);
  }

  window.addEventListener("storage", (ev) => {
    if (ev.key === "as_msg_realtime_ping" && ev.newValue) {
      try {
        const data = JSON.parse(ev.newValue);
        handleIncomingRealtimeEvent(data);
      } catch (_) {}
    }
  });

  let longPollAbortCtrl = null;
  let isRealtimeLoopActive = false;

  function startSyncEngine() {
    if (isRealtimeLoopActive) return;
    isRealtimeLoopActive = true;
    runRealtimeLongPoll();
  }

  function stopSyncEngine() {
    isRealtimeLoopActive = false;
    if (longPollAbortCtrl) {
      try { longPollAbortCtrl.abort(); } catch (_) {}
      longPollAbortCtrl = null;
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && currentUser && !isRealtimeLoopActive) {
      startSyncEngine();
    }
  });

  async function runRealtimeLongPoll() {
    if (!currentUser) return;

    while (currentUser && isRealtimeLoopActive) {
      const pollTargetChatId = activeConvoId;
      const pollSessionId = chatSessionCounter;

      try {
        longPollAbortCtrl = new AbortController();
        const url = `/api/msg?action=sync&wait=0&username=${encodeURIComponent(currentUser.username)}&chatId=${encodeURIComponent(pollTargetChatId || "")}&since=${lastMessageTimestamp}`;
        
        const res = await fetch(url, { signal: longPollAbortCtrl.signal });
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }

        const data = await res.json();
        const resChatId = data.chatId || pollTargetChatId;
        const newMsgs = data.newMessages || [];

        // STRICT CHAT BOUNDARY: If user switched conversations while awaiting response, do NOT render to active screen!
        if (activeConvoId !== resChatId || chatSessionCounter !== pollSessionId) {
          if (newMsgs.length > 0 && resChatId) {
            newMsgs.forEach((m) => appendLocalChatMessage(resChatId, { ...m, chatId: resChatId }));
            loadConversations();
          }
          await new Promise((r) => setTimeout(r, 1000));
          continue;
        }

        if (newMsgs.length > 0) {
          let hasIncoming = false;
          newMsgs.forEach((m) => {
            const mWithChat = { ...m, chatId: resChatId };
            // Ensure message belongs to currently open chat
            if (mWithChat.chatId !== activeConvoId) {
              appendLocalChatMessage(mWithChat.chatId, mWithChat);
              return;
            }

            if (!loadedMessageIds.has(m.id) && !document.getElementById(m.id)) {
              renderMessage(mWithChat, true);
              appendLocalChatMessage(activeConvoId, mWithChat);
              if (m.sender.toLowerCase() !== currentUser.username.toLowerCase()) {
                hasIncoming = true;
              }
            }
          });

          if (hasIncoming) {
            playChime("received");
            if (chatMessagesContainer) {
              const distFromBottom = chatMessagesContainer.scrollHeight - chatMessagesContainer.scrollTop - chatMessagesContainer.clientHeight;
              if (distFromBottom < 220) {
                scrollToBottom();
              }
            }
            fetch("/api/msg?action=mark_read", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ chatId: activeConvoId, username: currentUser.username }),
            });
            loadConversations();
          }
        }
        await new Promise((r) => setTimeout(r, 1000));
      } catch (err) {
        if (err.name !== "AbortError") {
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
    }
  }

  // Replaced aggressive 4s polling with real-time event bus and reactive cache updates (Zero Lag)

  // ---------------------------------------------------------------------------
  // New Chat & Real User Search
  // ---------------------------------------------------------------------------
  function openNewChatModal() {
    if (!newChatModal) return;
    newChatModal.style.display = "flex";
    if (newChatHandleInput) {
      newChatHandleInput.value = "";
      newChatHandleInput.focus();
    }
    searchAndRenderUsers("");
  }

  function closeNewChatModal() {
    if (newChatModal) newChatModal.style.display = "none";
  }

  async function searchAndRenderUsers(query = "") {
    if (!quickContactsList) return;
    quickContactsList.innerHTML = '<div style="padding: 12px; text-align: center; color: var(--text-secondary); font-size: 12px;">Searching network...</div>';

    try {
      const current = currentUser ? currentUser.username : "";
      const res = await fetch(`/api/msg?action=search_users&q=${encodeURIComponent(query)}&exclude=${encodeURIComponent(current)}`);
      if (!res.ok) throw new Error("Search failed");

      const data = await res.json();
      const EXCLUDED_USERNAMES = new Set(["as_support", "support", "system", "general", "admin", "cloud_pilot", "general_support", "generalsupport"]);
      const rawUsers = data.users || [];
      const users = rawUsers.filter((u) => {
        const uname = (u.username || "").toLowerCase();
        const dname = (u.displayName || "").toLowerCase();
        if (EXCLUDED_USERNAMES.has(uname)) return false;
        if (dname.includes("support") || dname.includes("general support")) return false;
        return true;
      });

      if (users.length === 0) {
        quickContactsList.innerHTML = `
          <div style="padding: 20px 10px; text-align: center; color: var(--text-secondary); font-size: 12px;">
            No users found matching "${escapeHtml(query)}".
          </div>
        `;
        return;
      }

      quickContactsList.innerHTML = users.map((u) => {
        const avatarHtml = renderAvatarHtml(u.displayName || u.username, u.pfp, "avatar-md");
        return `
          <div class="quick-contact-card" data-username="${u.username}" data-name="${escapeHtml(u.displayName || u.username)}" data-pfp="${escapeHtml(u.pfp || "")}" data-created="${u.createdAt || 0}" data-bio="${escapeHtml(u.bio || "")}">
            <div style="position: relative;">
              ${avatarHtml}
            </div>
            <div class="quick-contact-info">
              <div class="quick-contact-name">
                ${escapeHtml(u.displayName || u.username)}
                ${(u.verified || u.role === "owner" || (u.username && u.username.toLowerCase() === "as")) ? `<span class="verified-glyph">${ICONS.verified}</span>` : ""}
                ${(u.role === "owner" || (u.username && u.username.toLowerCase() === "as")) ? renderOwnerBadgeHtml(true) : ""}
              </div>
              <div class="quick-contact-handle">@${u.username}</div>
            </div>
            <button class="quick-chat-action-btn" type="button">Chat</button>
          </div>
        `;
      }).join("");

      quickContactsList.querySelectorAll(".quick-contact-card").forEach((card) => {
        card.addEventListener("click", () => {
          const handle = card.getAttribute("data-username");
          const name = card.getAttribute("data-name");
          const pfp = card.getAttribute("data-pfp") || null;
          startDirectChat(handle, name, pfp);
          closeNewChatModal();
        });
      });
    } catch (err) {
      quickContactsList.innerHTML = '<div style="padding: 12px; color: #ff453a; font-size: 12px;">Failed to search network users.</div>';
    }
  }

  let searchDebounce = null;
  if (newChatHandleInput) {
    newChatHandleInput.addEventListener("input", () => {
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(() => {
        searchAndRenderUsers(newChatHandleInput.value.trim());
      }, 250);
    });
  }

  function startDirectChat(targetHandle, targetName = null, targetPfp = null) {
    if (!currentUser) {
      showAuthOverlay("login");
      return;
    }
    const cleanTarget = targetHandle.toLowerCase().replace(/[^a-z0-9_]/g, "").trim();
    if (!cleanTarget || cleanTarget === currentUser.username.toLowerCase()) {
      alert("Please choose a different user to message.");
      return;
    }

    const sorted = [currentUser.username.toLowerCase(), cleanTarget].sort();
    const dmId = `dm_${sorted[0]}__${sorted[1]}`;

    const isTargetOwner = cleanTarget === "as";
    const meta = {
      id: dmId,
      type: "direct",
      handle: cleanTarget,
      name: targetName || (isTargetOwner ? "AS (Owner)" : cleanTarget),
      pfp: targetPfp || null,
      role: isTargetOwner ? "owner" : "",
      verified: isTargetOwner ? true : false,
      createdAt: isTargetOwner ? 633830400000 : Date.now(),
      bio: isTargetOwner ? "Official Owner of AS Platform" : "Available on AS Messages",
      lastMessage: null,
    };

    // Immediately register in local conversations list so chat never disappears
    updateLocalConversationPreview(dmId, null, meta);

    openChat(dmId, meta);
  }

  if (startChatByHandleBtn && newChatHandleInput) {
    startChatByHandleBtn.addEventListener("click", () => {
      const handle = newChatHandleInput.value.trim();
      if (handle) {
        startDirectChat(handle);
        closeNewChatModal();
      }
    });
  }

  if (openNewChatBtn) openNewChatBtn.addEventListener("click", openNewChatModal);
  if (closeNewChatModalBtn) closeNewChatModalBtn.addEventListener("click", closeNewChatModal);

  const sidebarMenuBtn = document.getElementById("sidebarMenuBtn");
  if (sidebarMenuBtn) {
    sidebarMenuBtn.addEventListener("click", openProfileModal);
  }

  // WhatsApp Filter Chips
  document.querySelectorAll(".filter-tab, .wa-filter-chip").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".filter-tab, .wa-filter-chip").forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      const filter = tab.getAttribute("data-filter");
      document.querySelectorAll(".convo-item, .conversation-item").forEach((item) => {
        const id = item.getAttribute("data-id");
        const isUnread = item.classList.contains("unread");
        if (filter === "all") item.style.display = "flex";
        else if (filter === "unread") item.style.display = isUnread ? "flex" : "none";
        else if (filter === "direct" || filter === "favourites") item.style.display = id.startsWith("dm_") ? "flex" : "none";
        else if (filter === "channels") item.style.display = !id.startsWith("dm_") ? "flex" : "none";
      });
    });
  });

  // Sidebar Filter Search
  if (chatSearchInput) {
    chatSearchInput.addEventListener("input", () => {
      const q = chatSearchInput.value.toLowerCase().trim();
      document.querySelectorAll(".convo-item").forEach((item) => {
        const text = item.textContent.toLowerCase();
        item.style.display = text.includes(q) ? "flex" : "none";
      });
    });
  }

  // Mobile Back Button
  if (mobileBackBtn && msgWorkspace) {
    mobileBackBtn.addEventListener("click", () => {
      msgWorkspace.classList.remove("mobile-chat-open");
      msgWorkspace.classList.remove("chat-open");
    });
  }

  // Lightbox Close
  if (closeLightboxBtn && mediaLightbox) {
    closeLightboxBtn.addEventListener("click", () => {
      mediaLightbox.style.display = "none";
    });
  }

  // ---------------------------------------------------------------------------
  // Block / Unblock Management & Settings Blocklist
  // ---------------------------------------------------------------------------
  function updateComposerBlockedState() {
    if (!activeConvoMeta || activeConvoMeta.type !== "direct" || !currentUser) {
      if (composerBlockedBanner) composerBlockedBanner.style.display = "none";
      if (composerCapsule) composerCapsule.style.display = "flex";
      return;
    }

    const partnerHandle = (activeConvoMeta.handle || "").toLowerCase();
    const isBlocked = Array.isArray(currentUser.blockedUsers) && currentUser.blockedUsers.includes(partnerHandle);

    if (isBlocked) {
      if (composerCapsule) composerCapsule.style.display = "none";
      if (composerReplyBanner) composerReplyBanner.style.display = "none";
      if (composerBlockedText) composerBlockedText.textContent = `You have blocked @${partnerHandle}. Unblock to send messages.`;
      if (composerBlockedBanner) composerBlockedBanner.style.display = "flex";
    } else {
      if (composerBlockedBanner) composerBlockedBanner.style.display = "none";
      if (composerCapsule) composerCapsule.style.display = "flex";
    }
  }

  // ---------------------------------------------------------------------------
  // iOS Two-Step Confirmation Guard for Block & Unblock Actions
  // ---------------------------------------------------------------------------
  function showTwoStepConfirmation({ type, targetUsername }) {
    return new Promise((resolve) => {
      if (!twoStepConfirmModal) {
        if (type === "block") {
          const s1 = confirm("Are you sure that you wanna block this user? its just a technical step but it has the tendency to break any relation into null");
          if (!s1) return resolve(false);
          const s2 = confirm(`Please confirm: Blocking @${targetUsername} will restrict all messaging. Finalize block?`);
          return resolve(s2);
        } else {
          const s1 = confirm("Are you sure that restart the convo by unblocking the user ?");
          if (!s1) return resolve(false);
          const s2 = confirm(`Please confirm: Unblocking @${targetUsername} will restore conversations and allow both parties to message again.`);
          return resolve(s2);
        }
      }

      let currentStep = 1;

      function renderStep() {
        if (type === "block") {
          if (currentStep === 1) {
            twoStepBadge.className = "two-step-badge";
            twoStepBadge.textContent = "Step 1 of 2 • Safety Check";
            twoStepIconWrap.className = "two-step-icon-wrap icon-block";
            twoStepIconWrap.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>`;
            twoStepTitle.textContent = `Block @${targetUsername}?`;
            twoStepDesc.textContent = "Are you sure that you wanna block this user? its just a technical step but it has the tendency to break any relation into null";
            twoStepCancelBtn.textContent = "Cancel";
            twoStepPrimaryBtn.className = "modal-btn primary-btn";
            twoStepPrimaryBtn.textContent = "Continue";
          } else {
            twoStepBadge.className = "two-step-badge badge-step-2";
            twoStepBadge.textContent = "Step 2 of 2 • Final Confirmation";
            twoStepIconWrap.className = "two-step-icon-wrap icon-block";
            twoStepIconWrap.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#ff453a" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
            twoStepTitle.textContent = `Confirm Blocking @${targetUsername}`;
            twoStepDesc.textContent = `Blocking @${targetUsername} will prevent them from sending you messages or seeing your profile updates. Are you sure you want to finalize this action?`;
            twoStepCancelBtn.textContent = "Back";
            twoStepPrimaryBtn.className = "modal-btn primary-btn two-step-primary-danger";
            twoStepPrimaryBtn.textContent = "Yes, Block User";
          }
        } else {
          // Unblock flow
          if (currentStep === 1) {
            twoStepBadge.className = "two-step-badge";
            twoStepBadge.textContent = "Step 1 of 2 • Restore Access";
            twoStepIconWrap.className = "two-step-icon-wrap icon-unblock";
            twoStepIconWrap.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>`;
            twoStepTitle.textContent = `Unblock @${targetUsername}?`;
            twoStepDesc.textContent = "Are you sure that restart the convo by unblocking the user ?";
            twoStepCancelBtn.textContent = "Cancel";
            twoStepPrimaryBtn.className = "modal-btn primary-btn";
            twoStepPrimaryBtn.textContent = "Continue";
          } else {
            twoStepBadge.className = "two-step-badge badge-unblock-step-2";
            twoStepBadge.textContent = "Step 2 of 2 • Final Confirmation";
            twoStepIconWrap.className = "two-step-icon-wrap icon-unblock";
            twoStepIconWrap.innerHTML = `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0a84ff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></svg>`;
            twoStepTitle.textContent = `Confirm Unblocking @${targetUsername}`;
            twoStepDesc.textContent = `Unblocking @${targetUsername} will immediately restore direct messaging and allow both of you to exchange messages again.`;
            twoStepCancelBtn.textContent = "Back";
            twoStepPrimaryBtn.className = "modal-btn primary-btn two-step-primary-normal";
            twoStepPrimaryBtn.textContent = "Yes, Unblock User";
          }
        }
      }

      function cleanup() {
        twoStepPrimaryBtn.removeEventListener("click", onPrimary);
        twoStepCancelBtn.removeEventListener("click", onCancel);
        if (closeTwoStepModalBtn) closeTwoStepModalBtn.removeEventListener("click", onClose);
        twoStepConfirmModal.style.display = "none";
      }

      function onPrimary() {
        if (currentStep === 1) {
          currentStep = 2;
          renderStep();
        } else {
          cleanup();
          resolve(true);
        }
      }

      function onCancel() {
        if (currentStep === 2) {
          currentStep = 1;
          renderStep();
        } else {
          cleanup();
          resolve(false);
        }
      }

      function onClose() {
        cleanup();
        resolve(false);
      }

      renderStep();
      twoStepPrimaryBtn.addEventListener("click", onPrimary);
      twoStepCancelBtn.addEventListener("click", onCancel);
      if (closeTwoStepModalBtn) closeTwoStepModalBtn.addEventListener("click", onClose);

      twoStepConfirmModal.style.display = "flex";
    });
  }

  async function toggleBlockUser(targetUsername) {
    if (!currentUser || !targetUsername) return;
    const cleanTarget = targetUsername.toLowerCase().trim();
    if (cleanTarget === "as") {
      showOwnerBlockAlert();
      return;
    }
    const isCurrentlyBlocked = Array.isArray(currentUser.blockedUsers) && currentUser.blockedUsers.includes(cleanTarget);
    const action = isCurrentlyBlocked ? "unblock_user" : "block_user";

    const confirmed = await showTwoStepConfirmation({
      type: isCurrentlyBlocked ? "unblock" : "block",
      targetUsername: cleanTarget,
    });
    if (!confirmed) return;

    try {
      const res = await fetch(`/api/msg?action=${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: currentUser.username,
          targetUser: cleanTarget,
          token: sessionToken,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        currentUser.blockedUsers = data.blockedUsers || [];
        localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));

        updateComposerBlockedState();
        loadConversations();
        if (contactInfoModal && contactInfoModal.style.display !== "none" && activeConvoMeta) {
          openContactInfo(activeConvoMeta);
        }
        renderSettingsBlocklist();
      } else {
        const errData = await res.json().catch(() => ({}));
        if (res.status === 403 || (errData.error && errData.error.includes("Owner"))) {
          showOwnerBlockAlert();
        }
      }
    } catch (err) {
      console.error("Error toggling block:", err);
    }
  }

  if (composerUnblockBtn) {
    composerUnblockBtn.addEventListener("click", () => {
      if (activeConvoMeta && activeConvoMeta.handle) {
        toggleBlockUser(activeConvoMeta.handle);
      }
    });
  }

  async function renderSettingsBlocklist() {
    if (!settingsBlocklistContainer || !currentUser) return;
    try {
      const res = await fetch(`/api/msg?action=get_blocklist&username=${encodeURIComponent(currentUser.username)}&token=${encodeURIComponent(sessionToken || "")}`);
      if (!res.ok) return;
      const data = await res.json();
      const list = data.blockedUsers || [];

      if (list.length === 0) {
        settingsBlocklistContainer.innerHTML = '<div class="blocklist-empty-msg">No blocked users</div>';
        return;
      }

      settingsBlocklistContainer.innerHTML = list.map((u) => {
        const avatarHtml = renderAvatarHtml(u.displayName || u.username, u.pfp, "avatar-sm");
        return `
          <div class="blocklist-item">
            <div class="blocklist-user-info">
              ${avatarHtml}
              <div class="blocklist-names">
                <span class="blocklist-name">${escapeHtml(u.displayName || u.username)}</span>
                <span class="blocklist-handle">@${escapeHtml(u.username)}</span>
              </div>
            </div>
            <button class="blocklist-unblock-btn" data-username="${escapeHtml(u.username)}" type="button">Unblock</button>
          </div>
        `;
      }).join("");

      settingsBlocklistContainer.querySelectorAll(".blocklist-unblock-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const uname = btn.getAttribute("data-username");
          toggleBlockUser(uname);
        });
      });
    } catch (err) {
      console.error("Error rendering blocklist:", err);
    }
  }


  // ---------------------------------------------------------------------------
  // iOS Message Reactions Storage & Icon System (Strictly Zero Emojis)
  // ---------------------------------------------------------------------------
  const REACTION_ICONS = {
    heart: `<svg class="reaction-badge-svg" width="14" height="14" viewBox="0 0 24 24" fill="#ff2d55"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`,
    thumbsup: `<svg class="reaction-badge-svg" width="14" height="14" viewBox="0 0 24 24" fill="#34c759"><path d="M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z"/></svg>`,
    thumbsdown: `<svg class="reaction-badge-svg" width="14" height="14" viewBox="0 0 24 24" fill="#ff9500"><path d="M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z"/></svg>`,
    haha: `<span style="font-size: 8px; font-weight: 800; line-height: 1; color: #ff9f0a;">HA</span>`,
    exclaim: `<span style="font-size: 11px; font-weight: 900; line-height: 1; color: #ff375f;">!!</span>`,
    question: `<span style="font-size: 11px; font-weight: 900; line-height: 1; color: #bf5af2;">?</span>`,
  };

  function renderReactionIconHtml(type) {
    return REACTION_ICONS[type] || REACTION_ICONS.heart;
  }

  function getMessageReactions(msgId) {
    try {
      const stored = localStorage.getItem(`as_msg_rx_${msgId}`);
      return stored ? JSON.parse(stored) : [];
    } catch (_) {
      return [];
    }
  }

  function toggleMessageReaction(msgId, reactionType) {
    if (!msgId) return;
    let list = getMessageReactions(msgId);
    if (list.includes(reactionType)) {
      list = list.filter(r => r !== reactionType);
    } else {
      list = [reactionType]; // 1 active reaction per user
    }
    try {
      localStorage.setItem(`as_msg_rx_${msgId}`, JSON.stringify(list));
    } catch (_) {}

    // Update row DOM
    const row = document.getElementById(msgId);
    if (row) {
      let badge = row.querySelector(".msg-reaction-container");
      if (list.length === 0) {
        if (badge) badge.remove();
      } else {
        if (!badge) {
          badge = document.createElement("div");
          badge.className = "msg-reaction-container";
          badge.setAttribute("data-msg-id", msgId);
          row.querySelector(".msg-bubble")?.appendChild(badge);
        }
        badge.innerHTML = `${list.map(r => `<span class="reaction-mini-icon">${renderReactionIconHtml(r)}</span>`).join("")}`;
      }
    }
    Taptic.reaction();
    playIosSound("tapback");
  }

  // ---------------------------------------------------------------------------
  // Double-Tap Quick Heart Burst Reaction
  // ---------------------------------------------------------------------------
  function triggerHeartBurst(bubbleEl, clientX, clientY) {
    const burst = document.createElement("div");
    burst.className = "ios-heart-burst";
    burst.innerHTML = `<svg width="42" height="42" viewBox="0 0 24 24" fill="#ff2d55"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
    
    const rect = bubbleEl.getBoundingClientRect();
    burst.style.left = `${(clientX || rect.left + rect.width / 2) - rect.left}px`;
    burst.style.top = `${(clientY || rect.top + rect.height / 2) - rect.top}px`;
    
    bubbleEl.appendChild(burst);
    setTimeout(() => burst.remove(), 700);
  }

  // ---------------------------------------------------------------------------
  // iOS Native Long-Press Context Menu & Tapback Manager
  // ---------------------------------------------------------------------------
  const iosMessageContextMenu = document.getElementById("iosMessageContextMenu");
  const iosContextBackdrop = document.getElementById("iosContextBackdrop");
  const iosContextWrapper = document.getElementById("iosContextWrapper");
  const iosContextPreview = document.getElementById("iosContextPreview");
  const ctxReplyBtn = document.getElementById("ctxReplyBtn");
  const ctxCopyBtn = document.getElementById("ctxCopyBtn");
  const ctxInfoBtn = document.getElementById("ctxInfoBtn");
  const ctxDeleteBtn = document.getElementById("ctxDeleteBtn");

  let activeContextMsg = null;

  function openIosContextMenu(msgData, bubbleEl) {
    if (!iosMessageContextMenu || !msgData) return;
    activeContextMsg = msgData;

    if (iosContextPreview) {
      iosContextPreview.innerHTML = "";
      const clone = bubbleEl.cloneNode(true);
      clone.querySelectorAll(".msg-reaction-container").forEach(el => el.remove());
      iosContextPreview.appendChild(clone);
    }

    if (ctxDeleteBtn) {
      const isOut = msgData.isOut;
      ctxDeleteBtn.style.display = isOut ? "flex" : "none";
    }

    iosMessageContextMenu.style.display = "flex";
    Taptic.medium();
    playIosSound("pop");
  }

  function closeIosContextMenu() {
    if (iosMessageContextMenu) {
      iosMessageContextMenu.style.display = "none";
    }
    activeContextMsg = null;
  }

  if (iosContextBackdrop) iosContextBackdrop.addEventListener("click", closeIosContextMenu);

  document.querySelectorAll(".tapback-btn").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const rx = btn.getAttribute("data-reaction");
      if (activeContextMsg && rx) {
        toggleMessageReaction(activeContextMsg.id, rx);
      }
      closeIosContextMenu();
    });
  });

  if (ctxReplyBtn) {
    ctxReplyBtn.addEventListener("click", () => {
      if (activeContextMsg) {
        startReplyToMessage({
          id: activeContextMsg.id,
          sender: activeContextMsg.sender,
          senderName: activeContextMsg.senderName,
          text: activeContextMsg.text,
          mediaType: activeContextMsg.mediaType,
        });
      }
      closeIosContextMenu();
    });
  }

  if (ctxCopyBtn) {
    ctxCopyBtn.addEventListener("click", () => {
      if (activeContextMsg && activeContextMsg.text) {
        navigator.clipboard?.writeText(activeContextMsg.text);
        Taptic.success();
      }
      closeIosContextMenu();
    });
  }

  if (ctxInfoBtn) {
    ctxInfoBtn.addEventListener("click", () => {
      closeIosContextMenu();
      openContactInfo(activeConvoMeta);
    });
  }

  if (ctxDeleteBtn) {
    ctxDeleteBtn.addEventListener("click", () => {
      if (activeContextMsg && activeContextMsg.id) {
        const row = document.getElementById(activeContextMsg.id);
        if (row) {
          row.style.transition = "opacity 0.2s ease, transform 0.2s ease";
          row.style.opacity = "0";
          row.style.transform = "scale(0.85)";
          setTimeout(() => row.remove(), 220);
        }
        Taptic.heavy();
      }
      closeIosContextMenu();
    });
  }

  // ---------------------------------------------------------------------------
  // iOS Gesture Binder (Swipe-To-Reply, Long-Press, Double-Tap)
  // ---------------------------------------------------------------------------
  function attachIosMessageGestures(row) {
    if (!row || row.hasAttribute("data-ios-bound")) return;
    row.setAttribute("data-ios-bound", "true");

    const bubbleContent = row.querySelector(".msg-bubble-content");
    const bubble = row.querySelector(".msg-bubble");
    const cue = row.querySelector(".swipe-reply-cue");
    if (!bubbleContent || !bubble) return;

    let startX = 0;
    let startY = 0;
    let currentX = 0;
    let isSwiping = false;
    let hasCrossedThreshold = false;
    let longPressTimer = null;
    let lastTapTime = 0;

    const msgId = row.id;
    const isOut = row.classList.contains("outgoing");
    const senderName = row.querySelector(".msg-sender-name")?.textContent || (isOut ? (currentUser?.displayName || currentUser?.username) : (activeConvoMeta?.name || activeConvoMeta?.handle || "Contact"));
    const text = row.querySelector(".msg-text-content")?.textContent || "";
    const isImg = !!row.querySelector(".msg-media-photo");
    const isAudio = !!row.querySelector(".voice-note-card");

    const msgData = {
      id: msgId,
      isOut,
      sender: isOut ? currentUser?.username : (activeConvoMeta?.handle || "contact"),
      senderName,
      text,
      mediaType: isImg ? "image" : (isAudio ? "audio" : null),
    };

    function startLongPress(e) {
      clearTimeout(longPressTimer);
      longPressTimer = setTimeout(() => {
        openIosContextMenu(msgData, bubble);
      }, 460);
    }

    function cancelLongPress() {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }

    // Double-Tap Quick Heart
    bubble.addEventListener("click", (e) => {
      const now = Date.now();
      if (now - lastTapTime < 280) {
        cancelLongPress();
        toggleMessageReaction(msgId, "heart");
        triggerHeartBurst(bubble, e.clientX, e.clientY);
        lastTapTime = 0;
      } else {
        lastTapTime = now;
      }
    });

    // Touch events for swipe-to-reply
    row.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      currentX = startX;
      isSwiping = false;
      hasCrossedThreshold = false;
      startLongPress(e);
    }, { passive: true });

    row.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 1) return;
      currentX = e.touches[0].clientX;
      const currentY = e.touches[0].clientY;
      const dx = currentX - startX;
      const dy = currentY - startY;

      // If finger moved > 8px, cancel long-press
      if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
        cancelLongPress();
      }

      // Check horizontal swipe intent
      if (!isSwiping && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        isSwiping = true;
      }

      if (isSwiping) {
        // Swiping direction (allow pulling bubble inward towards center)
        const pullDir = isOut ? -1 : 1;
        const rawOffset = dx * pullDir;
        if (rawOffset > 0) {
          // Logarithmic rubber band spring resistance
          const dampened = Math.min(68, Math.pow(rawOffset, 0.82) * 2.2);
          bubbleContent.style.transform = `translateX(${dampened * pullDir}px)`;
          bubbleContent.style.transition = "none";

          if (cue) {
            cue.style.opacity = Math.min(1, dampened / 40);
            cue.style.transform = `translateY(-50%) scale(${0.7 + (dampened / 68) * 0.4})`;
            if (dampened >= 48) {
              if (!hasCrossedThreshold) {
                hasCrossedThreshold = true;
                cue.classList.add("cue-active");
                Taptic.medium();
              }
            } else {
              if (hasCrossedThreshold) {
                hasCrossedThreshold = false;
                cue.classList.remove("cue-active");
              }
            }
          }
        }
      }
    }, { passive: true });

    function onTouchEnd() {
      cancelLongPress();
      if (isSwiping) {
        bubbleContent.style.transition = "transform 0.35s cubic-bezier(0.32, 0.72, 0, 1)";
        bubbleContent.style.transform = "translateX(0)";
        if (cue) {
          cue.style.transition = "opacity 0.25s ease, transform 0.25s ease";
          cue.style.opacity = "0";
          cue.style.transform = "translateY(-50%) scale(0.6)";
          cue.classList.remove("cue-active");
        }
        if (hasCrossedThreshold) {
          Taptic.success();
          playIosSound("sent");
          startReplyToMessage(msgData);
        }
      }
      isSwiping = false;
      hasCrossedThreshold = false;
    }

    row.addEventListener("touchend", onTouchEnd, { passive: true });
    row.addEventListener("touchcancel", onTouchEnd, { passive: true });

    // Desktop Context Menu (Right Click)
    bubble.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      cancelLongPress();
      openIosContextMenu(msgData, bubble);
    });
  }

  // ---------------------------------------------------------------------------
  // iOS Pull-To-Refresh Physical Physics Engine
  // ---------------------------------------------------------------------------
  function setupPullToRefresh(containerEl, ptrEl, onRefresh) {
    if (!containerEl || !ptrEl) return;
    let startY = 0;
    let isPulling = false;
    let thresholdTriggered = false;

    containerEl.addEventListener("touchstart", (e) => {
      if (containerEl.scrollTop <= 0 && e.touches.length === 1) {
        startY = e.touches[0].clientY;
        isPulling = false;
        thresholdTriggered = false;
      } else {
        startY = 0;
      }
    }, { passive: true });

    containerEl.addEventListener("touchmove", (e) => {
      if (!startY || e.touches.length !== 1 || containerEl.scrollTop > 0) return;
      const currentY = e.touches[0].clientY;
      const dy = currentY - startY;

      if (dy > 8) {
        isPulling = true;
        const damp = Math.min(68, Math.pow(dy, 0.8) * 1.5);
        ptrEl.style.height = `${damp}px`;
        ptrEl.classList.add("pulling");

        // Rotate blades progressively
        const spinner = ptrEl.querySelector(".ios-ptr-spinner");
        if (spinner) {
          spinner.style.transform = `rotate(${(damp / 55) * 270}deg)`;
        }

        if (damp >= 50) {
          if (!thresholdTriggered) {
            thresholdTriggered = true;
            Taptic.selection();
          }
        } else {
          thresholdTriggered = false;
        }
      }
    }, { passive: true });

    containerEl.addEventListener("touchend", () => {
      if (!isPulling) return;
      isPulling = false;
      startY = 0;

      if (thresholdTriggered) {
        ptrEl.style.height = "42px";
        ptrEl.classList.remove("pulling");
        ptrEl.classList.add("refreshing");
        playIosSound("refresh");
        Taptic.medium();

        Promise.resolve(onRefresh()).finally(() => {
          setTimeout(() => {
            ptrEl.style.height = "0";
            ptrEl.classList.remove("refreshing");
          }, 350);
        });
      } else {
        ptrEl.style.height = "0";
        ptrEl.classList.remove("pulling");
      }
    }, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // iOS Interactive Edge-Swipe Back Navigation (UINavigationController feel)
  // ---------------------------------------------------------------------------
  function setupEdgeSwipeBack() {
    let edgeStartX = 0;
    let edgeStartY = 0;
    let isEdgeSwiping = false;
    const pane = msgChatPane;
    const sidebar = msgSidebar;

    window.addEventListener("touchstart", (e) => {
      if (window.innerWidth <= 768 && msgWorkspace?.classList.contains("mobile-chat-open")) {
        if (e.touches.length === 1 && e.touches[0].clientX < 32) {
          edgeStartX = e.touches[0].clientX;
          edgeStartY = e.touches[0].clientY;
          isEdgeSwiping = false;
        }
      }
    }, { passive: true });

    window.addEventListener("touchmove", (e) => {
      if (!edgeStartX || e.touches.length !== 1) return;
      const curX = e.touches[0].clientX;
      const curY = e.touches[0].clientY;
      const dx = curX - edgeStartX;
      const dy = curY - edgeStartY;

      if (!isEdgeSwiping && dx > 15 && dx > Math.abs(dy) * 1.5) {
        isEdgeSwiping = true;
        document.body.classList.add("edge-nav-swiping");
      }

      if (isEdgeSwiping && dx > 0 && pane) {
        pane.style.transform = `translateX(${dx}px)`;
        if (sidebar) {
          const progress = Math.min(1, dx / window.innerWidth);
          sidebar.style.transform = `scale(${0.96 + progress * 0.04})`;
          sidebar.style.opacity = `${0.7 + progress * 0.3}`;
        }
      }
    }, { passive: true });

    window.addEventListener("touchend", (e) => {
      if (!isEdgeSwiping || !pane) {
        edgeStartX = 0;
        return;
      }
      isEdgeSwiping = false;
      document.body.classList.remove("edge-nav-swiping");

      const finalDx = e.changedTouches[0].clientX - edgeStartX;
      edgeStartX = 0;

      if (finalDx > window.innerWidth * 0.32) {
        // Complete navigation back
        pane.style.transition = "transform 0.25s cubic-bezier(0.32, 0.72, 0, 1)";
        pane.style.transform = "translateX(100%)";
        if (sidebar) {
          sidebar.style.transition = "transform 0.25s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.25s ease";
          sidebar.style.transform = "scale(1)";
          sidebar.style.opacity = "1";
        }
        Taptic.light();
        setTimeout(() => {
          if (mobileBackBtn) mobileBackBtn.click();
          pane.style.transform = "";
          pane.style.transition = "";
          if (sidebar) {
            sidebar.style.transform = "";
            sidebar.style.opacity = "";
            sidebar.style.transition = "";
          }
        }, 260);
      } else {
        // Spring cancel
        pane.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)";
        pane.style.transform = "translateX(0)";
        if (sidebar) {
          sidebar.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.28s ease";
          sidebar.style.transform = "";
          sidebar.style.opacity = "";
        }
        setTimeout(() => {
          pane.style.transform = "";
          pane.style.transition = "";
          if (sidebar) {
            sidebar.style.transform = "";
            sidebar.style.opacity = "";
            sidebar.style.transition = "";
          }
        }, 290);
      }
    }, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // iOS Modal Drag-To-Dismiss Physics
  // ---------------------------------------------------------------------------
  function attachModalSheetDrag(modalEl, cardEl, onClose) {
    if (!modalEl || !cardEl) return;
    const handle = cardEl.querySelector(".sheet-drag-handle");
    const dragTarget = handle || cardEl;

    let startY = 0;
    let currentY = 0;
    let isDragging = false;

    dragTarget.addEventListener("touchstart", (e) => {
      if (e.touches.length === 1) {
        startY = e.touches[0].clientY;
        currentY = startY;
        isDragging = true;
        cardEl.style.transition = "none";
      }
    }, { passive: true });

    dragTarget.addEventListener("touchmove", (e) => {
      if (!isDragging || e.touches.length !== 1) return;
      currentY = e.touches[0].clientY;
      const dy = currentY - startY;

      if (dy > 0) {
        cardEl.style.transform = `translateY(${dy}px)`;
      } else {
        // Rubber band upward
        cardEl.style.transform = `translateY(${dy * 0.2}px)`;
      }
    }, { passive: true });

    function onDragEnd() {
      if (!isDragging) return;
      isDragging = false;
      const dy = currentY - startY;
      startY = 0;

      if (dy > 85) {
        cardEl.style.transition = "transform 0.24s cubic-bezier(0.32, 0.72, 0, 1)";
        cardEl.style.transform = "translateY(100%)";
        Taptic.light();
        setTimeout(() => {
          cardEl.style.transform = "";
          cardEl.style.transition = "";
          if (typeof onClose === "function") onClose();
          else modalEl.style.display = "none";
        }, 250);
      } else {
        cardEl.style.transition = "transform 0.28s cubic-bezier(0.32, 0.72, 0, 1)";
        cardEl.style.transform = "";
        setTimeout(() => {
          cardEl.style.transition = "";
        }, 290);
      }
    }

    dragTarget.addEventListener("touchend", onDragEnd, { passive: true });
    dragTarget.addEventListener("touchcancel", onDragEnd, { passive: true });
  }

  // ---------------------------------------------------------------------------
  // iOS Visual Viewport Keyboard Smoothing
  // ---------------------------------------------------------------------------
  function initVisualViewportSync() {
    if (!window.visualViewport) return;

    function handleViewport() {
      const vh = window.visualViewport.height;
      const offsetTop = window.visualViewport.offsetTop;
      const fullH = window.innerHeight;
      const kbHeight = Math.max(0, fullH - vh);

      if (window.innerWidth <= 768 && msgChatPane) {
        if (kbHeight > 120) {
          // Keyboard visible: push composer right above it
          composerCapsule?.style.setProperty("bottom", `${kbHeight}px`);
          if (chatMessagesContainer) {
            chatMessagesContainer.style.paddingBottom = `${kbHeight + 60}px`;
            chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
          }
        } else {
          composerCapsule?.style.removeProperty("bottom");
          if (chatMessagesContainer) {
            chatMessagesContainer.style.removeProperty("padding-bottom");
          }
        }
      }
    }

    window.visualViewport.addEventListener("resize", handleViewport);
    window.visualViewport.addEventListener("scroll", handleViewport);

    // Tap on message list blurs keyboard smoothly
    messagesFlow?.addEventListener("touchstart", (e) => {
      if (document.activeElement === messageTextInput && e.target !== messageTextInput) {
        messageTextInput.blur();
      }
    }, { passive: true });
  }


  // ---------------------------------------------------------------------------
  // App Initialization & Session Verification
  // ---------------------------------------------------------------------------
  async function init() {
    if (relayStatusText) relayStatusText.textContent = "AS Cloud • 5 Relay Nodes Active";

    // Initialize iOS Experience Systems

  // ---------------------------------------------------------------------------
  // iOS Offline Screen & Walking Cat Roamer System (Strictly Zero Emojis)
  // ---------------------------------------------------------------------------
  function initOfflineSystem() {
    const offlineOverlay = document.getElementById("iosOfflineOverlay");
    const retryBtn = document.getElementById("offlineRetryBtn");
    const timerNotice = document.getElementById("offlineTimerNotice");
    const roamingCat = document.getElementById("offlineRoamingCat");
    if (!offlineOverlay) return;

    let isOffline = !navigator.onLine;
    let autoRetryTimer = null;
    let secondsLeft = 4;

    // Cat Roamer Physics State
    let catX = 60;
    let catY = 300;
    let targetX = 60;
    let targetY = 300;
    let facing = 1; // 1 = right, -1 = left
    let isRoamingActive = false;
    let animFrameId = null;
    let pauseTimer = null;
    let isPausedAtTarget = false;

    function getBounds() {
      const isMobile = window.innerWidth <= 768;
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (isMobile) {
        return {
          minX: 10,
          maxX: Math.max(20, w - 125),
          minY: Math.max(280, h * 0.55),
          maxY: Math.max(300, h - 110),
          speed: 1.25,
        };
      } else {
        return {
          minX: 35,
          maxX: Math.max(80, w - 175),
          minY: Math.max(160, h * 0.45),
          maxY: Math.max(220, h - 130),
          speed: 1.85,
        };
      }
    }

    function pickNewTarget() {
      const b = getBounds();
      targetX = b.minX + Math.random() * (b.maxX - b.minX);
      targetY = b.minY + Math.random() * (b.maxY - b.minY);
      isPausedAtTarget = false;
      if (roamingCat) {
        roamingCat.classList.add("cat-is-walking");
      }
    }

    function updateCatRoam() {
      if (!isRoamingActive || !roamingCat || offlineOverlay.style.display === "none") return;

      const b = getBounds();

      // Keep cat strictly within visible bounds on screen resize
      catX = Math.max(b.minX, Math.min(b.maxX, catX));
      catY = Math.max(b.minY, Math.min(b.maxY, catY));

      if (!isPausedAtTarget) {
        const dx = targetX - catX;
        const dy = targetY - catY;
        const dist = Math.hypot(dx, dy);

        if (dist > 6) {
          const vx = (dx / dist) * b.speed;
          const vy = (dy / dist) * b.speed;
          catX += vx;
          catY += vy;

          // Flip direction when walking left vs right
          if (dx > 2) facing = 1;
          else if (dx < -2) facing = -1;

          roamingCat.style.transform = `translate3d(${catX}px, ${catY}px, 0) scaleX(${facing})`;
          if (!roamingCat.classList.contains("cat-is-walking")) {
            roamingCat.classList.add("cat-is-walking");
          }
        } else {
          // Arrived at target: pause and sniff for packets
          isPausedAtTarget = true;
          roamingCat.classList.remove("cat-is-walking");

          clearTimeout(pauseTimer);
          const pauseDuration = 1600 + Math.random() * 1400; // 1.6s to 3s sniff
          pauseTimer = setTimeout(() => {
            if (isRoamingActive) {
              pickNewTarget();
            }
          }, pauseDuration);
        }
      }

      animFrameId = requestAnimationFrame(updateCatRoam);
    }

    function startRoaming() {
      if (isRoamingActive) return;
      isRoamingActive = true;
      const b = getBounds();
      catX = (b.minX + b.maxX) / 2;
      catY = (b.minY + b.maxY) / 2;
      pickNewTarget();
      animFrameId = requestAnimationFrame(updateCatRoam);
    }

    function stopRoaming() {
      isRoamingActive = false;
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      clearTimeout(pauseTimer);
    }

    function showOfflineScreen() {
      if (!isOffline) return;
      offlineOverlay.style.display = "flex";
      offlineOverlay.setAttribute("aria-hidden", "false");
      if (typeof Taptic !== "undefined") Taptic.warning();
      if (typeof playIosSound !== "undefined") playIosSound("pop");
      startRoaming();
      startAutoRetryCountdown();
    }

    function hideOfflineScreen(instant = false) {
      if (instant) {
        stopRoaming();
        offlineOverlay.style.display = "none";
        offlineOverlay.setAttribute("aria-hidden", "true");
        return;
      }
      const card = offlineOverlay.querySelector(".ios-offline-card");
      if (card) card.classList.add("restored");
      if (roamingCat) roamingCat.classList.add("restored");
      const badgeText = offlineOverlay.querySelector(".offline-badge-text");
      if (badgeText) badgeText.textContent = "Online • Connection Restored";
      if (typeof Taptic !== "undefined") Taptic.success();
      if (typeof playIosSound !== "undefined") playIosSound("refresh");

      setTimeout(() => {
        offlineOverlay.style.transition = "opacity 0.35s var(--ios-spring-bounce)";
        offlineOverlay.style.opacity = "0";
        setTimeout(() => {
          stopRoaming();
          offlineOverlay.style.display = "none";
          offlineOverlay.style.opacity = "";
          offlineOverlay.style.transition = "";
          offlineOverlay.setAttribute("aria-hidden", "true");
          if (card) card.classList.remove("restored");
          if (roamingCat) roamingCat.classList.remove("restored");
          if (badgeText) badgeText.textContent = "Offline • Cat Radar Active";
        }, 350);
      }, 750);
    }

    async function testConnection() {
      if (retryBtn) {
        retryBtn.classList.add("retrying");
        const lbl = retryBtn.querySelector(".retry-btn-label");
        if (lbl) lbl.textContent = "Checking...";
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch("/api/health?t=" + Date.now(), {
          cache: "no-store",
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok || res.status < 500) {
          isOffline = false;
          hideOfflineScreen();
          return true;
        }
      } catch (_) {
        // Still offline
      } finally {
        if (retryBtn) {
          retryBtn.classList.remove("retrying");
          const lbl = retryBtn.querySelector(".retry-btn-label");
          if (lbl) lbl.textContent = "Check Connection";
        }
      }
      return false;
    }

    function startAutoRetryCountdown() {
      clearInterval(autoRetryTimer);
      secondsLeft = 4;
      if (timerNotice) timerNotice.textContent = `Auto-reconnecting in ${secondsLeft}s...`;

      autoRetryTimer = setInterval(async () => {
        secondsLeft--;
        if (secondsLeft > 0) {
          if (timerNotice) timerNotice.textContent = `Auto-reconnecting in ${secondsLeft}s...`;
        } else {
          secondsLeft = 4;
          if (timerNotice) timerNotice.textContent = "Checking connection...";
          const restored = await testConnection();
          if (restored) {
            clearInterval(autoRetryTimer);
          } else {
            if (timerNotice) timerNotice.textContent = `Auto-reconnecting in ${secondsLeft}s...`;
          }
        }
      }, 1000);
    }

    window.addEventListener("offline", () => {
      isOffline = true;
      showOfflineScreen();
    });

    window.addEventListener("online", async () => {
      const restored = await testConnection();
      if (restored) {
        clearInterval(autoRetryTimer);
      }
    });

    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        if (typeof Taptic !== "undefined") Taptic.selection();
        testConnection();
      });
    }

    if (!navigator.onLine) {
      showOfflineScreen();
    }
  }

    initOfflineSystem();
    setupEdgeSwipeBack();
    initVisualViewportSync();

    const convoPtr = document.getElementById("convoPtr");
    if (convoPtr && conversationList) {
      setupPullToRefresh(conversationList, convoPtr, async () => {
        await loadConversations();
      });
    }

    const chatPtr = document.getElementById("chatPtr");
    if (chatPtr && chatMessagesContainer) {
      setupPullToRefresh(chatMessagesContainer, chatPtr, async () => {
        if (activeConvoId) {
          await loadChatHistory(activeConvoId, chatSessionCounter);
        }
      });
    }

    // Attach modal sheet drag-to-dismiss physics
    const contactInfoSheet = document.getElementById("contactInfoSheet");
    if (contactInfoModal && contactInfoSheet) {
      attachModalSheetDrag(contactInfoModal, contactInfoSheet, closeContactInfo);
    }
    const profileEditCard = document.querySelector(".profile-edit-card");
    if (profileModal && profileEditCard) {
      attachModalSheetDrag(profileModal, profileEditCard, closeProfileModal);
    }
    const newChatCard = document.querySelector(".new-chat-card");
    if (newChatModal && newChatCard) {
      attachModalSheetDrag(newChatModal, newChatCard, closeNewChatModal);
    }
    const mediaPreviewCard = document.querySelector(".media-preview-card");
    if (mediaPreviewModal && mediaPreviewCard) {
      attachModalSheetDrag(mediaPreviewModal, mediaPreviewCard, closeMediaPreviewModal);
    }

    // Bind Taptic feedback to filter chips, buttons and tabs
    document.querySelectorAll(".wa-filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => Taptic.selection());
    });
    document.querySelectorAll(".wa-rail-item").forEach((item) => {
      item.addEventListener("click", () => Taptic.light());
    });

    // Auto-verify / auto-fill if link opened with email verification code
    const urlParams = new URLSearchParams(window.location.search);
    const urlEmail = urlParams.get("email");
    const urlCode = urlParams.get("code");
    if (urlEmail && urlCode) {
      localStorage.setItem("as_invite_cleared", "true");
      renderHomeGateViews();
      showAuthOverlay("email");
      if (homeEmailInput) homeEmailInput.value = urlEmail;
      activeEmailAddress = urlEmail;
      if (homeEmailTargetDisplay) homeEmailTargetDisplay.textContent = urlEmail;
      if (emailStepInput) emailStepInput.style.display = "none";
      if (emailStepVerify) emailStepVerify.style.display = "block";
      if (homeEmailCodeInput) homeEmailCodeInput.value = urlCode;
      setTimeout(() => {
        handleVerifyHomeEmailCode();
      }, 400);
      return;
    }

    if (currentUser && sessionToken) {
      // 1. Immediately render UI and unhide workspace with local session (0ms instant login)
      renderNavProfile();
      hideAuthOverlay();

      // 2. Load conversations from localStorage cache immediately (0ms instant list)
      try {
        const savedConvos = localStorage.getItem(`as_msg_convos_${currentUser.username}`);
        if (savedConvos) {
          conversations = JSON.parse(savedConvos);
          renderConversationList();
        }
      } catch (_) {}

      // 3. Fetch fresh conversations from backend
      await loadConversations();
      if (window.innerWidth > 768) {
        await openChat(activeConvoId);
      } else {
        if (msgWorkspace) {
          msgWorkspace.classList.remove("mobile-chat-open");
          msgWorkspace.classList.remove("chat-open");
        }
      }
      startSyncEngine();

      // 4. Validate session in background (ONLY logout if explicit 401)
      try {
        const res = await fetch(`/api/msg?action=verify_session&token=${encodeURIComponent(sessionToken)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            currentUser = { ...currentUser, ...data.user };
            localStorage.setItem("as_msg_current_user", JSON.stringify(currentUser));
            renderNavProfile();
          }
        } else if (res.status === 401) {
          // Token is cryptographically expired or forged
          currentUser = null;
          sessionToken = null;
          localStorage.removeItem("as_msg_current_user");
          localStorage.removeItem("as_msg_token");
          showAuthOverlay("login");
        }
      } catch (err) {
        console.warn("Session check offline or slow, maintaining local session:", err);
      }
      return;
    }

    showAuthOverlay("login");
  }

  // Home Support Modal Handlers
  window.openHomeSupportModal = function () {
    const modal = document.getElementById("homeSupportModal");
    if (modal) modal.style.display = "flex";
    const directBtn = document.getElementById("homeDirectSupportEmailRedirectBtn");
    if (directBtn && currentUser) {
      directBtn.href = `mailto:tanuqna@proton.me?subject=${encodeURIComponent("AS Cloud Support Request (@" + currentUser.username + ")")}&body=${encodeURIComponent("Hello AS Cloud Support Team,\n\nAccount: @" + currentUser.username + "\n\nPlease describe your inquiry:\n")}`;
    }
  };

  window.closeHomeSupportModal = function () {
    const modal = document.getElementById("homeSupportModal");
    if (modal) modal.style.display = "none";
  };

  const copyHomeSupportBtn = document.getElementById("copyHomeSupportBtn");
  if (copyHomeSupportBtn) {
    copyHomeSupportBtn.addEventListener("click", () => {
      navigator.clipboard.writeText("tanuqna@proton.me").then(() => {
        copyHomeSupportBtn.textContent = "Copied!";
        setTimeout(() => { copyHomeSupportBtn.textContent = "Copy"; }, 2000);
      }).catch(() => {});
    });
  }

  const railSupportBtn = document.getElementById("railSupportBtn");
  if (railSupportBtn) railSupportBtn.addEventListener("click", window.openHomeSupportModal);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
