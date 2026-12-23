// cadence/js/media.js — AS Drive-Grade Resumable Parallel Chunked Upload Engine + Voice Recorder
import { state, formatBytes } from "./state.js";

function xhrPutChunk(url, ticket, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url, true);
    xhr.timeout = 180000;
    xhr.setRequestHeader("Authorization", "Bearer " + ticket);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) onProgress(ev.loaded);
    };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText || "{}"); } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && data.ok) resolve(data);
      else reject(Object.assign(new Error(data.error || `Chunk HTTP ${xhr.status}`), { status: xhr.status }));
    };
    xhr.onerror = () => reject(new Error("Network error"));
    xhr.ontimeout = () => reject(new Error("Timeout"));
    xhr.send(blob);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function inferMediaKind(fileOrMime, name = "") {
  const mime = typeof fileOrMime === "string" ? fileOrMime : (fileOrMime?.type || "");
  const nm = String(name || fileOrMime?.name || "").toLowerCase();
  if (mime.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp|avif)$/i.test(nm)) return "image";
  if (mime.startsWith("video/") || /\.(mp4|webm|mov|mkv)$/i.test(nm)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|opus)$/i.test(nm)) return "audio";
  return "file";
}

export async function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("File read failed"));
    r.readAsDataURL(file);
  });
}

export async function compressAvatar(file, maxDim = 360) {
  const url = await fileToDataUrl(file);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      resolve(cv.toDataURL("image/webp", 0.86));
    };
    img.onerror = () => resolve(url);
    img.src = url;
  });
}

async function relayChunkedUpload(file, onProgress) {
  const headers = { "Content-Type": "application/json" };
  if (state.token) headers.Authorization = "Bearer " + state.token;

  const tRes = await fetch("/api/msg?action=media_ticket", {
    method: "POST",
    headers,
    body: JSON.stringify({
      username: state.user?.username,
      filename: file.name || "file.bin",
      contentType: file.type || "application/octet-stream",
      totalSize: file.size,
    }),
  });
  const tData = await tRes.json().catch(() => ({}));
  if (!tRes.ok || !tData.relayAvailable || !tData.uploadUrl || !tData.ticket) return null;

  const { uploadUrl, ticket } = tData;
  const initRes = await fetch(`${uploadUrl}/init`, {
    method: "POST",
    headers: { Authorization: "Bearer " + ticket, "Content-Type": "application/json" },
    body: JSON.stringify({
      totalSize: file.size,
      filename: file.name || "file.bin",
      contentType: file.type || "application/octet-stream",
    }),
  });
  if (!initRes.ok) return null;
  const initData = await initRes.json();
  const sessionId = initData.sessionId;
  const chunkSize = Number(initData.chunkSize || tData.chunkSize || 4 * 1024 * 1024);
  const maxWorkers = Math.max(2, Math.min(6, Number(initData.concurrency || tData.concurrency || 4)));

  const chunks = [];
  for (let start = 0; start < file.size; start += chunkSize) {
    chunks.push({ start, end: Math.min(file.size, start + chunkSize) });
  }

  const totalSize = file.size;
  const startedAt = performance.now();
  const inFlight = new Map();
  let completedBytes = 0;
  let nextIdx = 0;

  const emit = () => {
    let flying = 0;
    for (const v of inFlight.values()) flying += v;
    const loaded = Math.min(totalSize, completedBytes + flying);
    const sec = Math.max(0.2, (performance.now() - startedAt) / 1000);
    const speed = loaded / sec;
    const mbps = speed / 1048576;
    const eta = speed > 5000 ? Math.ceil((totalSize - loaded) / speed) : 0;
    const pct = Math.min(86, Math.max(2, (loaded / totalSize) * 86));
    onProgress({ pct, label: `${mbps.toFixed(1)} MB/s · ${eta > 0 ? `${eta}s` : "..."}` });
  };

  const workers = Array.from({ length: Math.min(maxWorkers, chunks.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= chunks.length) break;
      const { start, end } = chunks[idx];
      const slice = file.slice(start, end);
      let lastErr = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        inFlight.set(idx, 0);
        try {
          await xhrPutChunk(
            `${uploadUrl}/upload/chunk/${encodeURIComponent(sessionId)}?offset=${start}`,
            ticket,
            slice,
            (loaded) => { inFlight.set(idx, Math.min(end - start, loaded)); emit(); }
          );
          inFlight.delete(idx);
          completedBytes += end - start;
          emit();
          lastErr = null;
          break;
        } catch (err) {
          inFlight.delete(idx);
          lastErr = err;
          if ([401, 403, 404, 413].includes(err.status)) throw err;
          await sleep(Math.min(6000, 800 * Math.pow(1.6, attempt)));
          try {
            const stR = await fetch(`${uploadUrl}/upload/status/${encodeURIComponent(sessionId)}`, {
              headers: { Authorization: "Bearer " + ticket },
            });
            if (stR.ok) {
              const st = await stR.json();
              const missing = Array.isArray(st.missingRanges) ? st.missingRanges.some(([a, b]) => a < end && b > start) : true;
              if (!missing) { completedBytes += end - start; emit(); lastErr = null; break; }
            }
          } catch {}
        }
      }
      if (lastErr) throw lastErr;
    }
  });

  await Promise.all(workers);
  onProgress({ pct: 89, label: "Finalizing..." });

  const compRes = await fetch(`${uploadUrl}/upload/complete`, {
    method: "POST",
    headers: { Authorization: "Bearer " + ticket, "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
  const compData = await compRes.json().catch(() => ({}));
  if (compData.state === "done" && compData.result) {
    onProgress({ pct: 100, label: "Done" });
    return compData.result;
  }

  for (let i = 0; i < 600; i++) {
    await sleep(i < 6 ? 350 : 750);
    const stR = await fetch(`${uploadUrl}/upload/status/${encodeURIComponent(sessionId)}`, {
      headers: { Authorization: "Bearer " + ticket },
    });
    if (!stR.ok) continue;
    const st = await stR.json();
    if (st.state === "done" && st.result) {
      onProgress({ pct: 100, label: "Done" });
      return st.result;
    }
    if (st.state === "error") throw new Error(st.error || "Upload finalize failed");
    const cPct = totalSize > 0 ? Math.min(99, 89 + (Number(st.committedBytes || 0) / totalSize) * 10) : 92;
    onProgress({ pct: cPct, label: `Saving ${Math.round(cPct)}%` });
  }
  throw new Error("Finalize timeout");
}

export async function cadenceUploadFile(file, onProgress = () => {}) {
  // Primary path: AS Drive-grade parallel chunked resumable upload to Cadence Media Releases
  try {
    const res = await relayChunkedUpload(file, onProgress);
    if (res?.mediaUrl) {
      return {
        mediaUrl: res.mediaUrl,
        mediaType: inferMediaKind(file.type, res.originalName || file.name),
        mediaMeta: { name: res.originalName || file.name, size: file.size, mime: res.mime || file.type || "application/octet-stream" },
      };
    }
  } catch (err) {
    if (file.size > 6 * 1024 * 1024) throw err;
  }

  // Fallback path for small files when relay is mid-restart
  if (file.size > 6 * 1024 * 1024) {
    throw new Error(`Relay restarting (${formatBytes(file.size)} > 6 MB direct limit)`);
  }
  onProgress({ pct: 35, label: "Uploading..." });
  const dataUrl = await fileToDataUrl(file);
  const r = await fetch("/api/msg?action=media_upload_direct", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: "Bearer " + state.token } : {}),
    },
    body: JSON.stringify({
      username: state.user?.username,
      filename: file.name || `media_${Date.now()}`,
      contentType: file.type || "application/octet-stream",
      dataUrl,
    }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.mediaUrl) throw new Error(d.error || "Upload failed");
  onProgress({ pct: 100, label: "Done" });
  return {
    mediaUrl: d.mediaUrl,
    mediaType: inferMediaKind(file.type, file.name),
    mediaMeta: { name: file.name || "media", size: file.size, mime: file.type || "application/octet-stream" },
  };
}

// Live Audio Voice Note Recorder with Amplitude Waveform Sampling
export class VoiceRecorder {
  constructor() {
    this.stream = null;
    this.recorder = null;
    this.chunks = [];
    this.startedAt = 0;
    this.audioCtx = null;
    this.analyser = null;
    this.samples = [];
    this.timer = null;
  }

  async start(onTick) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
    this.recorder = mime ? new MediaRecorder(this.stream, { mimeType: mime }) : new MediaRecorder(this.stream);
    this.chunks = [];
    this.samples = [];
    this.startedAt = Date.now();
    this.recorder.ondataavailable = (e) => { if (e.data.size > 0) this.chunks.push(e.data); };
    this.recorder.start(120);

    try {
      this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 64;
      src.connect(this.analyser);
    } catch {}

    const buf = new Uint8Array(32);
    this.timer = setInterval(() => {
      let level = 0.25 + Math.random() * 0.25;
      if (this.analyser) {
        this.analyser.getByteFrequencyData(buf);
        const avg = buf.reduce((a, b) => a + b, 0) / buf.length;
        level = Math.max(0.12, Math.min(1, avg / 160));
      }
      this.samples.push(Math.round(level * 100) / 100);
      if (this.samples.length > 48) this.samples.shift();
      onTick?.((Date.now() - this.startedAt) / 1000, this.samples);
    }, 140);
  }

  async stop() {
    clearInterval(this.timer);
    if (!this.recorder) return null;
    const duration = Math.max(1, Math.round((Date.now() - this.startedAt) / 1000));
    const blob = await new Promise((resolve) => {
      this.recorder.onstop = () => resolve(new Blob(this.chunks, { type: this.recorder.mimeType || "audio/webm" }));
      this.recorder.stop();
    });
    this.cleanup();
    const ext = (blob.type || "").includes("ogg") ? "ogg" : "webm";
    const file = new File([blob], `voice_${Date.now()}.${ext}`, { type: blob.type || "audio/webm" });
    const waveform = this.samples.slice(-32);
    return { file, duration, waveform };
  }

  cancel() {
    clearInterval(this.timer);
    try { this.recorder?.stop(); } catch {}
    this.cleanup();
  }

  cleanup() {
    try { this.stream?.getTracks().forEach((t) => t.stop()); } catch {}
    try { this.audioCtx?.close(); } catch {}
    this.stream = null; this.recorder = null; this.audioCtx = null; this.analyser = null;
  }
}
