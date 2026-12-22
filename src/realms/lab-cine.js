// A dark room for looking at the pieces of the films one by one: star, below, orr, orrSky are on window.
import nox from './nox.js';
export default { ...nox, id: 'lab-cine', async build(k) { const live = await nox.build(k), c = live.cosmos; Object.assign(window, { star: c.star, below: c.below, orr: c.orrery, orrSky: c.sky }); return live; } };
