// nistoera/trainer.js — GTA-Style Command & Mod Center ([F4] / 0 0 0 / Mods Button)
export const TELEPORT_SPOTS = [
  { id: 'downtown', label: 'Downtown Plaza', x: 0, y: 0.4, z: 16, yaw: 0 },
  { id: 'airport', label: 'Bay Airport Runway', x: -342, y: 0.4, z: -120, yaw: 0 },
  { id: 'docks', label: 'Container Dockyard', x: 64, y: 0.4, z: 318, yaw: -Math.PI / 2 },
  { id: 'mountain', label: 'Vinehill Summit', x: -240, y: 18.8, z: -345, yaw: Math.PI },
  { id: 'bridge', label: 'Suspension Bridge', x: 350, y: 0.6, z: 0, yaw: -Math.PI / 2 },
  { id: 'pier', label: 'Ferris Wheel Pier', x: 344, y: 0.5, z: 112, yaw: -Math.PI / 2 },
  { id: 'stunt', label: 'Stunt Park Mega Ramp', x: 0, y: 0.4, z: -36, yaw: 0 },
  { id: 'garage', label: 'Pay-n-Spray Garage', x: -78, y: 0.4, z: 8, yaw: Math.PI / 2 },
];

export const CHEAT_CODES = {
  FLYCAR: { label: 'Fly Mode Toggled [F9]', fn: (s) => s.toggleFly() },
  TURBO: { label: 'Engine Boost → 3×', fn: (s) => s.setBoost(3.0) },
  HYPER: { label: 'Engine Boost → 6×', fn: (s) => s.setBoost(6.0) },
  MOON: { label: 'Low-Gravity Moon Physics', fn: (s) => s.setGravity(0.32) },
  EARTH: { label: 'Normal Earth Gravity', fn: (s) => s.setGravity(1.0) },
  SLOWMO: { label: 'Slow-Mo Time (0.45×)', fn: (s) => s.setTimeScale(0.45) },
  NORMAL: { label: 'Real-Time Speed (1.0×)', fn: (s) => s.setTimeScale(1.0) },
  CHAOS: { label: '5-Star Police Chase!', fn: (s) => s.setWanted(5) },
  LAWYERUP: { label: 'Wanted Stars Cleared', fn: (s) => s.setWanted(0) },
  CLEAR: { label: 'Wanted Stars Cleared', fn: (s) => s.setWanted(0) },
  CASH: { label: '+$10,000 Bonus Cash', fn: (s) => s.addCash(10000) },
  STORM: { label: 'Rain Storm Activated', fn: (s) => s.setWeather('storm') },
  NIGHT: { label: 'Midnight Neon Clock (01:00)', fn: (s) => s.setClock(1.0) },
  SUNSET: { label: 'Golden Sunset Clock (18:45)', fn: (s) => s.setClock(18.75) },
  MIDDAY: { label: 'Bright Noon Clock (12:30)', fn: (s) => s.setClock(12.5) },
};

export function createTrainerController(state, hooks) {
  const api = {
    toggleFly() {
      state.flyMode = !state.flyMode;
      hooks.syncUI();
      hooks.toast(state.flyMode ? 'Fly Mode ON • WASD + Space/Ctrl + Shift' : 'Fly Mode OFF');
    },
    setBoost(v) {
      state.boostMult = Math.max(1, Math.min(10, Number(v) || 1));
      hooks.syncUI();
    },
    setGravity(v) {
      state.gravityScale = Math.max(0.2, Math.min(1.8, Number(v) || 1));
      hooks.applyGravity(state.gravityScale);
      hooks.syncUI();
    },
    setTimeScale(v) {
      state.timeScale = Math.max(0.2, Math.min(1.5, Number(v) || 1));
      hooks.syncUI();
    },
    setWanted(n) { hooks.setWanted(n); },
    addCash(amt) { hooks.addCash(amt); },
    setWeather(w) { hooks.setWeather(w); },
    setClock(hr) {
      state.clockHour = ((Number(hr) % 24) + 24) % 24;
      hooks.applyClock(state.clockHour);
      hooks.syncUI();
    },
    runCode(raw) {
      const key = String(raw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      const entry = CHEAT_CODES[key];
      if (!entry) { hooks.toast(`Unknown code: ${key || '—'}`); return false; }
      entry.fn(api);
      hooks.toast(`CODE: ${entry.label}`);
      return true;
    },
  };

  // Detect triple-zero secret shortcut (`0 0 0`) just like classic trainers!
  const zeroHits = [];
  window.addEventListener('keydown', (e) => {
    if (document.activeElement?.tagName === 'INPUT') return;
    if (e.key === '0') {
      const now = performance.now();
      zeroHits.push(now);
      while (zeroHits.length && now - zeroHits[0] > 900) zeroHits.shift();
      if (zeroHits.length >= 3) {
        zeroHits.length = 0;
        hooks.toggleDrawer();
      }
    }
  });

  return api;
}

export function formatClockHour(hr) {
  const h = Math.floor(((hr % 24) + 24) % 24);
  const m = Math.floor((hr - Math.floor(hr)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
