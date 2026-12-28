// The sky library. Realms compose `vec3 skyColor(vec3 rd, float life, float detail)` from it, or call one of the finished skies below.
// detail 0 = light probe (cheap, no stars), 1 = seen by eye, directly or in water.
import { SKY_CORE } from './sky/core.js';
import { SKY_AIR, AIRS } from './sky/air.js';
import { SKY_DEEP } from './sky/deep.js';
import { SKY_BODIES } from './sky/bodies.js';
import { SKY_HEROES } from './sky/heroes.js';
export const SKY_LIB = `${SKY_CORE}${SKY_AIR}${SKY_DEEP}${SKY_BODIES}${SKY_HEROES}`;
/** skies whose GLSL mentions one of these need the painted cube */
export const USES_PAINT = /\b(galaxy|skGalaxy|skFields|skyNox|web)\s*\(/;
export const USES_GIANT = /\b(skGiant|skyAurum)\s*\(/;
export const USES_CIRRUS = /\b(skSheet|skyAurum|skyCaelum)\s*\(/;
export const USES_LUNA = /\bskLuna\s*\(/;
/** a realm brings its own air (realm.air) or gets the one that belongs to the finished sky it calls */
export const airOf = realm => realm.air || AIRS[(realm.skyGLSL.replace(SKY_LIB, '').match(/\bsky[A-Z]\w+(?=\s*\()/g) || []).find(n => AIRS[n])];
