// How this person likes it. Remembered on this device only.
const KEY = 'rebirth.ways', still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
/** learned: which gestures the hands already know, so nobody is told twice */
export const ways = { quality: 'auto', volume: 1, sensitivity: 1, invert: false, calm: still(), subtitles: true, haptics: true, learned: {}, ...read() };
export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(ways)); } catch { /* private mode */ } };

export const el = (tag, cls = '', html = '', attrs = {}) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
