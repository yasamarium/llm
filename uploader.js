// AS Cloud Direct Resumable Upload Engine (XHR byte-level progress + idempotent resume + async commit)
(function () {
  'use strict';

  function formatSize(b) {
    const n = Number(b || 0);
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    if (n < 1024 * 1024 * 1024) return (n / (1024 * 1024)).toFixed(2) + ' MB';
    return (n / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  function xhrPutChunk(url, ticket, offset, blob, onByteProgress, timeoutMs) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', url, true);
      xhr.timeout = timeoutMs || 180000;
      xhr.setRequestHeader('Authorization', 'Bearer ' + ticket);
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');

      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable && onByteProgress) {
          onByteProgress(ev.loaded);
        }
      };

      xhr.onload = () => {
        let data = {};
        try { data = JSON.parse(xhr.responseText || '{}'); } catch {}
        if (xhr.status >= 200 && xhr.status < 300 && data.ok) {
          resolve(data);
        } else {
          reject(Object.assign(new Error(data.error || ('Chunk HTTP ' + xhr.status)), { status: xhr.status }));
        }
      };

      xhr.onerror = () => reject(new Error('Network error during chunk transfer'));
      xhr.ontimeout = () => reject(new Error('Chunk transfer timed out'));
      xhr.onabort = () => reject(new Error('Chunk transfer aborted'));
      xhr.send(blob);
    });
  }

  async function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  window.asRelayUpload = async function asRelayUpload(opts) {
    const {
      target,
      file,
      filename,
      customName = '',
      contentType = 'application/octet-stream',
      folder = 'Root',
      isPublic = true,
      authToken = '',
      onProgress = () => {},
    } = opts || {};

    // 1. Obtain short-lived HMAC ticket from Vercel (zero file bytes pass through Vercel!)
    const ticketHeaders = { 'Content-Type': 'application/json' };
    if (authToken) ticketHeaders.Authorization = 'Bearer ' + authToken;

    async function requestTicket(forceFresh = false) {
      const qs = forceFresh ? '&fresh=1' : '';
      const r = await fetch('/api/upload?action=upload_ticket' + qs, {
        method: 'POST',
        headers: ticketHeaders,
        body: JSON.stringify({
          target,
          filename: filename || file.name,
          customName,
          contentType: contentType || file.type || 'application/octet-stream',
          folder,
          isPublic,
          totalSize: file.size,
          fresh: forceFresh,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401 || r.status === 413) {
        throw new Error(d.error || ('Upload rejected (HTTP ' + r.status + ')'));
      }
      return { ok: r.ok, data: d };
    }

    let tRes;
    try {
      tRes = await requestTicket(false);
    } catch (err) {
      if (/rejected|limit|Sign in/i.test(err.message)) throw err;
      return null;
    }
    if (!tRes.ok || !tRes.data.relayAvailable || !tRes.data.uploadUrl || !tRes.data.ticket) {
      return null;
    }

    let { uploadUrl, ticket } = tRes.data;
    let tData = tRes.data;

    // 2. Initialize resumable disk session (retry once with fresh ticket if cached endpoint rotated)
    async function tryInit() {
      return fetch(uploadUrl + '/init', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + ticket,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          totalSize: file.size,
          filename: filename || file.name,
          customName,
          contentType: contentType || file.type || 'application/octet-stream',
          folder,
          isPublic,
        }),
      });
    }

    let initRes = null;
    try {
      initRes = await tryInit();
    } catch {
      const fresh = await requestTicket(true).catch(() => null);
      if (fresh && fresh.ok && fresh.data.relayAvailable && fresh.data.uploadUrl) {
        uploadUrl = fresh.data.uploadUrl;
        ticket = fresh.data.ticket;
        tData = fresh.data;
        initRes = await tryInit().catch(() => null);
      }
    }
    if (!initRes) return null;

    if (!initRes.ok) {
      if (initRes.status === 413 || initRes.status === 401) {
        const errD = await initRes.json().catch(() => ({}));
        throw new Error(errD.error || ('Upload rejected (HTTP ' + initRes.status + ')'));
      }
      return null;
    }

    const initData = await initRes.json();
    const sessionId = initData.sessionId;
    const chunkSize = Number(initData.chunkSize || tData.chunkSize || 4 * 1024 * 1024);
    const maxWorkers = Math.max(2, Math.min(8, Number(initData.concurrency || tData.concurrency || 4)));

    // 3. Upload chunks with 2 parallel XHR workers (smooth byte-level progress & idempotent resume)
    const chunks = [];
    for (let start = 0; start < file.size; start += chunkSize) {
      chunks.push({ start, end: Math.min(file.size, start + chunkSize) });
    }

    const totalSize = file.size;
    const startedAt = performance.now();
    const inFlight = new Map();
    const completedSet = new Set();
    let completedBytes = 0;
    let nextIdx = 0;

    let rafScheduled = false;
    function emitUploadProgress(force = false) {
      if (rafScheduled && !force) return;
      rafScheduled = true;
      const run = () => {
        rafScheduled = false;
        let flying = 0;
        for (const v of inFlight.values()) flying += v;
        const loaded = Math.min(totalSize, completedBytes + flying);
        const elapsedSec = Math.max(0.2, (performance.now() - startedAt) / 1000);
        const speedBps = loaded / elapsedSec;
        const speedMbps = speedBps / (1024 * 1024);
        const remSec = speedBps > 5000 ? Math.ceil((totalSize - loaded) / speedBps) : 0;
        const pct = Math.min(86, Math.max(1, (loaded / totalSize) * 86));
        const eta = remSec > 0 ? (remSec >= 60 ? `~${Math.floor(remSec / 60)}m ${remSec % 60}s left` : `~${remSec}s left`) : 'Calculating...';
        onProgress({
          phase: 'upload',
          pct,
          loaded,
          total: totalSize,
          speedMbps,
          label: `${formatSize(loaded)} / ${formatSize(totalSize)} (${speedMbps.toFixed(1)} MB/s · ${eta})`,
        });
      };
      if (force || typeof requestAnimationFrame !== 'function') run();
      else requestAnimationFrame(run);
    }

    const concurrency = Math.min(maxWorkers, chunks.length);
    const workers = Array.from({ length: concurrency }, async () => {
      while (true) {
        const idx = nextIdx++;
        if (idx >= chunks.length) break;
        const { start, end } = chunks[idx];
        const slice = file.slice(start, end);
        const len = end - start;
        let lastErr = null;

        for (let attempt = 0; attempt < 5; attempt++) {
          inFlight.set(idx, 0);
          try {
            const url = `${uploadUrl}/upload/${encodeURIComponent(sessionId)}?offset=${start}`;
            await xhrPutChunk(url, ticket, start, slice, (loaded) => {
              inFlight.set(idx, Math.min(len, loaded));
              emitUploadProgress();
            });
            inFlight.delete(idx);
            completedSet.add(idx);
            completedBytes += len;
            emitUploadProgress();
            lastErr = null;
            break;
          } catch (err) {
            inFlight.delete(idx);
            lastErr = err;
            if (err.status === 401 || err.status === 403 || err.status === 404 || err.status === 413) {
              throw err;
            }
            // Wait with backoff, and check server ranges to avoid re-sending already-landed bytes
            await sleep(Math.min(8000, 1000 * Math.pow(1.7, attempt)));
            try {
              const stRes = await fetch(`${uploadUrl}/status/${encodeURIComponent(sessionId)}`, {
                headers: { Authorization: 'Bearer ' + ticket },
              });
              if (stRes.ok) {
                const st = await stRes.json();
                const stillMissing = Array.isArray(st.missingRanges)
                  ? st.missingRanges.some(([a, b]) => a < end && b > start)
                  : true;
                if (!stillMissing) {
                  completedSet.add(idx);
                  completedBytes += len;
                  emitUploadProgress();
                  lastErr = null;
                  break;
                }
              }
            } catch {}
          }
        }
        if (lastErr) throw lastErr;
      }
    });

    await Promise.all(workers);

    // 4. Trigger asynchronous commit to permanent storage (no proxy timeout even for 2 GB+)
    onProgress({
      phase: 'commit',
      pct: 88,
      loaded: totalSize,
      total: totalSize,
      label: 'Finalizing on AS Cloud Edge...',
    });

    const compRes = await fetch(uploadUrl + '/complete', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + ticket,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sessionId }),
    });
    const compData = await compRes.json().catch(() => ({}));
    if (!compRes.ok && compRes.status !== 202) {
      throw new Error(compData.error || ('Finalize failed (HTTP ' + compRes.status + ')'));
    }
    if (compData.state === 'done' && compData.result) {
      onProgress({ phase: 'done', pct: 100, label: 'Completed' });
      return compData.result;
    }

    // 5. Poll async commit progress until permanent asset is live (fast initial polling)
    for (let poll = 0; poll < 600; poll++) {
      await sleep(poll < 6 ? 400 : 800);
      const stRes = await fetch(`${uploadUrl}/status/${encodeURIComponent(sessionId)}`, {
        headers: { Authorization: 'Bearer ' + ticket },
      });
      if (!stRes.ok) {
        if (poll > 5 && stRes.status === 404) throw new Error('Upload session expired while finalizing.');
        continue;
      }
      const st = await stRes.json();
      if (st.state === 'done' && st.result) {
        onProgress({ phase: 'done', pct: 100, label: 'Completed' });
        return st.result;
      }
      if (st.state === 'error') {
        throw new Error(st.error || 'Storage commit failed.');
      }
      const cBytes = Number(st.committedBytes || 0);
      const cPct = totalSize > 0 ? Math.min(99, 88 + (cBytes / totalSize) * 11) : 92;
      const showPct = totalSize > 0 ? Math.round((cBytes / totalSize) * 100) : 0;
      onProgress({
        phase: 'commit',
        pct: cPct,
        loaded: cBytes,
        total: totalSize,
        label: `Saving to permanent storage... ${showPct}%`,
      });
    }

    throw new Error('Finalizing took too long. Please check your file list shortly.');
  };
})();
