// Global Site Access Gate — Enforces Membership Code or Invitation Key across all routes
(function () {
  'use strict';

  // Pages with their own built-in full auth gate (#asAuthGateOverlay) handle gating via app.js
  const hasNativeChatGate = () => Boolean(document.getElementById('asAuthGateOverlay'));

  // Public AS Drive share viewer links (/d/<shareId> and /f/<folderId>) open without requiring a membership key
  const isPublicShareViewerRoute = () => {
    const p = window.location.pathname || '';
    if (/^\/[df]\/[A-Za-z0-9_-]{4,36}(?:\/.*)?$/i.test(p)) return true;
    const qs = new URLSearchParams(window.location.search || '');
    const sp = qs.get('share');
    const fp = qs.get('folder');
    const valid = (v) => Boolean(v && /^[A-Za-z0-9_-]{4,36}$/.test(v.trim()));
    return (p === '/drive' || p === '/drive.html') && (valid(sp) || valid(fp));
  };
  if (isPublicShareViewerRoute()) return;

  function isStoredInviteValid() {
    try {
      return localStorage.getItem('as_invite_cleared') === 'true' && Boolean(localStorage.getItem('as_invite_pass'));
    } catch (_) {
      return false;
    }
  }

  let lockStyleEl = null;

  function applyPreLockStyle() {
    if (lockStyleEl) return;
    lockStyleEl = document.createElement('style');
    lockStyleEl.id = 'asGlobalGateLockStyle';
    lockStyleEl.textContent = `
      html, body { overflow: hidden !important; background: #000 !important; }
      body > *:not(#asGlobalSiteGate) { visibility: hidden !important; pointer-events: none !important; }
    `;
    (document.head || document.documentElement).appendChild(lockStyleEl);
  }

  function removePreLockStyle() {
    if (lockStyleEl && lockStyleEl.parentNode) {
      lockStyleEl.parentNode.removeChild(lockStyleEl);
      lockStyleEl = null;
    }
  }

  function mountGateOverlay(noticeMsg = '') {
    if (hasNativeChatGate()) return;
    applyPreLockStyle();

    const buildUI = () => {
      if (hasNativeChatGate()) {
        removePreLockStyle();
        return;
      }
      if (document.getElementById('asGlobalSiteGate')) return;

      const wrap = document.createElement('div');
      wrap.id = 'asGlobalSiteGate';
      wrap.style.cssText = [
        'position:fixed', 'inset:0', 'z-index:2147483647',
        'background:rgba(0,0,0,0.96)', 'backdrop-filter:blur(22px)', '-webkit-backdrop-filter:blur(22px)',
        'display:flex', 'align-items:center', 'justify-content:center', 'padding:18px',
        'font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif',
        'font-feature-settings:"cv02","cv03","cv04","cv11"',
        'color:#f5f5f7', 'visibility:visible', 'pointer-events:auto'
      ].join(';');

      wrap.innerHTML = `
        <div style="width:100%;max-width:410px;background:#0a0a0c;border:1px solid rgba(255,255,255,0.13);border-radius:22px;padding:26px 24px;box-shadow:0 32px 90px rgba(0,0,0,0.92),inset 0 1px 0 rgba(255,255,255,0.06);display:flex;flex-direction:column;gap:18px;">
          <div style="display:flex;flex-direction:column;align-items:center;text-align:center;gap:9px;">
            <div style="width:48px;height:48px;border-radius:14px;background:linear-gradient(180deg,#1a1a20,#0d0d11);border:1px solid rgba(255,255,255,0.18);display:flex;align-items:center;justify-content:center;box-shadow:inset 0 1px 0 rgba(255,255,255,0.1);">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5L20 7v10l-8 4.5-8-4.5V7l8-4.5z"/><path d="M12 7.2L16.5 12 12 16.8 7.5 12 12 7.2z" fill="#fff" stroke="none"/></svg>
            </div>
            <h2 style="font-size:20px;font-weight:700;letter-spacing:-0.03em;margin:0;color:#fff;">Private Access</h2>
            <p style="font-size:13px;color:#8e8e93;line-height:1.45;margin:0;">Enter your Permanent Membership Code or Invitation Key to continue.</p>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;padding:4px;background:#121216;border:1px solid rgba(255,255,255,0.08);border-radius:12px;">
            <button id="asGateTabMem" type="button" style="padding:8px 10px;border-radius:8px;border:none;background:#fff;color:#000;font-weight:700;font-size:12.5px;cursor:pointer;transition:background-color .16s ease,color .16s ease;">Membership Code</button>
            <button id="asGateTabInv" type="button" style="padding:8px 10px;border-radius:8px;border:none;background:transparent;color:#8e8e93;font-weight:600;font-size:12.5px;cursor:pointer;transition:background-color .16s ease,color .16s ease;">Invitation Key</button>
          </div>

          <form id="asGateForm" style="display:flex;flex-direction:column;gap:13px;">
            <div style="display:flex;flex-direction:column;gap:6px;">
              <label id="asGateLabel" for="asGateInput" style="font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.05em;color:#8e8e93;">Permanent Membership Code</label>
              <div style="display:flex;gap:8px;align-items:center;">
                <input id="asGateInput" type="password" placeholder="Enter membership code" autocomplete="off" style="flex:1;min-width:0;background:#121216;border:1px solid rgba(255,255,255,0.13);color:#fff;padding:11px 13px;border-radius:11px;font-size:15px;outline:none;font-family:JetBrains Mono,monospace;">
                <button id="asGateEye" type="button" style="padding:11px 13px;border-radius:11px;border:1px solid rgba(255,255,255,0.13);background:#141418;color:#d4d4d8;font-size:12px;font-weight:600;cursor:pointer;">Show</button>
              </div>
            </div>

            <div id="asGateErr" style="display:${noticeMsg ? 'block' : 'none'};padding:9px 12px;border-radius:10px;background:rgba(255,69,58,0.12);border:1px solid rgba(255,69,58,0.35);color:#ff6961;font-size:12.5px;line-height:1.4;">${noticeMsg}</div>

            <button id="asGateSubmit" type="submit" style="padding:11.5px 16px;border-radius:12px;border:none;background:#fff;color:#000;font-size:14px;font-weight:700;cursor:pointer;transition:opacity .15s ease,transform .15s ease;">Unlock AS Cloud</button>
          </form>
        </div>
      `;

      document.body.appendChild(wrap);

      let mode = 'membership';
      const tabMem = document.getElementById('asGateTabMem');
      const tabInv = document.getElementById('asGateTabInv');
      const lbl = document.getElementById('asGateLabel');
      const inp = document.getElementById('asGateInput');
      const eye = document.getElementById('asGateEye');
      const err = document.getElementById('asGateErr');
      const btn = document.getElementById('asGateSubmit');

      const setMode = (m) => {
        mode = m;
        err.style.display = 'none';
        if (m === 'membership') {
          tabMem.style.background = '#fff'; tabMem.style.color = '#000'; tabMem.style.fontWeight = '700';
          tabInv.style.background = 'transparent'; tabInv.style.color = '#8e8e93'; tabInv.style.fontWeight = '600';
          lbl.textContent = 'Permanent Membership Code';
          inp.type = 'password';
          inp.placeholder = 'Enter membership code';
          eye.style.display = 'inline-block';
        } else {
          tabInv.style.background = '#fff'; tabInv.style.color = '#000'; tabInv.style.fontWeight = '700';
          tabMem.style.background = 'transparent'; tabMem.style.color = '#8e8e93'; tabMem.style.fontWeight = '600';
          lbl.textContent = 'Invitation Key';
          inp.type = 'text';
          inp.placeholder = 'Enter invite key (e.g. AS-INV-XXXX)';
          eye.style.display = 'none';
        }
        inp.value = '';
        inp.focus();
      };

      tabMem.addEventListener('click', () => setMode('membership'));
      tabInv.addEventListener('click', () => setMode('invite'));
      eye.addEventListener('click', () => {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        eye.textContent = show ? 'Hide' : 'Show';
      });

      document.getElementById('asGateForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = inp.value.trim();
        if (!code) {
          err.textContent = mode === 'invite' ? 'Please enter your invitation key.' : 'Please enter your permanent membership code.';
          err.style.display = 'block';
          return;
        }
        err.style.display = 'none';
        btn.disabled = true;
        btn.textContent = 'Verifying...';
        try {
          const r = await fetch('/api/msg?action=verify_invite_gate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, type: mode }),
          });
          const data = await r.json().catch(() => ({}));
          if (r.ok && data && data.valid && data.passToken) {
            localStorage.setItem('as_invite_cleared', 'true');
            localStorage.setItem('as_invite_pass', data.passToken);
            removePreLockStyle();
            wrap.remove();
            window.dispatchEvent(new CustomEvent('as-gate-unlocked'));
          } else {
            err.textContent = (data && data.error) || 'Invalid membership code or invitation key.';
            err.style.display = 'block';
          }
        } catch (_) {
          err.textContent = 'Verification server unreachable. Please try again.';
          err.style.display = 'block';
        } finally {
          btn.disabled = false;
          btn.textContent = 'Unlock Website';
        }
      });

      setTimeout(() => inp.focus(), 50);
    };

    if (document.body) buildUI();
    else window.addEventListener('DOMContentLoaded', buildUI);
  }

  // Immediate check before page interaction
  if (!isStoredInviteValid()) {
    if (document.readyState === 'loading') {
      // Wait for DOM so chat.html's native #asAuthGateOverlay can be detected accurately
      applyPreLockStyle();
      window.addEventListener('DOMContentLoaded', () => {
        if (hasNativeChatGate()) {
          removePreLockStyle();
        } else {
          mountGateOverlay();
        }
      });
    } else if (!hasNativeChatGate()) {
      mountGateOverlay();
    }
  } else {
    // Cryptographic background verification of stored passToken
    const passToken = localStorage.getItem('as_invite_pass');
    fetch('/api/msg?action=verify_invite_gate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkPass: true, passToken }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (!d || !d.valid) {
          localStorage.removeItem('as_invite_cleared');
          localStorage.removeItem('as_invite_pass');
          if (!hasNativeChatGate()) {
            mountGateOverlay('Your access pass expired or is invalid. Please verify again.');
          }
        }
      })
      .catch(() => {});
  }
})();
