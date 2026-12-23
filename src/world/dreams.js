// Dreams have numbers. The first few were chosen by hand; after them every dream leads to one other, always the same.
const FIRST = [5, 7, 3, 12, 2, 21, 1, 4];
export const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const firstDream = FIRST[0], isDream = id => !!id && id.startsWith('dream:'), dreamNumber = id => +(/^dream:(\d+)$/.exec(id || '')?.[1] ?? NaN);
export const nextDream = n => FIRST[FIRST.indexOf(+n) + 1 || 99] ?? 1 + hash('after ' + n) % 99999;
/** a dream can be handed to someone else: the address says #dream-4711 */
export const fromAddress = () => { const m = /^#dream-(\d{1,6})$/.exec(location.hash); return m ? 'dream:' + +m[1] : null; };
export const toAddress = id => { const h = isDream(id) ? '#' + id.replace(':', '-') : ''; if (location.hash !== h) try { history.replaceState(history.state, '', h || location.pathname + location.search); } catch { /* a sealed frame has no address */ } };
