// The sky library. Realms compose `vec3 skyColor(vec3 rd, float life, float detail)` from it, or call one of the finished skies below.
// detail 0 = light probe (cheap, no stars), 1 = seen by eye, directly or in water.
import { SKY_CORE } from './sky/core.js';
import { SKY_DEEP } from './sky/deep.js';
import { SKY_HEROES } from './sky/heroes.js';
export const SKY_LIB = `${SKY_CORE}${SKY_DEEP}${SKY_HEROES}`;
/** skies whose GLSL mentions one of these need the painted cube */
export const USES_PAINT = /\b(galaxy|skGalaxy|skFields|skyNox)\s*\(/;
