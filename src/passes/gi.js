// World-space global illumination. (base: sky irradiance only; owned by the light builder)
import { G } from '../core/globals.js';
import { SH_EVAL } from '../glsl/common.js';
/** uniforms every shader that includes GI_GLSL must merge in */
export const GI_UNIFORMS = {};
/** vec3 giIrr(P, N, V): irradiance / PI arriving at a surface, sky + bounce, occlusion-aware */
export const GI_GLSL = /* glsl */`vec3 giIrr(vec3 P, vec3 N, vec3 V){ return shIrr(N)*uAmbient; }`;
export class GIPass {
  constructor(engine) { this.engine = engine; }
  setRealm(realm, world) {}    // world.solids holds the triangles + BVH, terrain via terrainH()
  render(t) {}                 // once per frame, before the G-buffer
}
