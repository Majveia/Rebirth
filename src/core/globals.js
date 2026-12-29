// Global uniforms, shared BY REFERENCE by every material in the universe.
// Never replace a G.x object; only mutate G.x.value.
import * as THREE from 'three';

const v2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const v4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w);
const m4 = () => new THREE.Matrix4();

export const MAX_WAVES = 8;

export const G = {
  // time
  uTime: { value: 0 }, uDt: { value: 1 / 60 }, uFrame: { value: 0 },
  // resolution of the pass currently rendering at internal res: xy = px, zw = 1/px
  uRes: { value: v4(1, 1, 1, 1) }, uOutRes: { value: v4(1, 1, 1, 1) },
  // camera (world space). uVPJ = the matrix gl_Position must use (jittered / shadow / mirror)
  uVPJ: { value: m4() }, uVP: { value: m4() }, uPrevVP: { value: m4() },
  uInvVPJ: { value: m4() }, uInvVP: { value: m4() }, uViewM: { value: m4() }, uProjM: { value: m4() },
  uCam: { value: v3() }, uPrevCam: { value: v3() }, uCamFwd: { value: v3(0, 0, -1) },
  uCamRight: { value: v3(1, 0, 0) }, uCamUp: { value: v3(0, 1, 0) },
  uProjInfo: { value: v4(1, 1, 0.2, 20000) }, // tan(fovx/2), tan(fovy/2), near, far
  uJitter: { value: v2() },                   // uv offset of this frame's grid: a part of a pixel, and every other time a whole one more
  uJitterWas: { value: v2() },                // and of the last frame's: where a memory kept in that grid has to be read
  // key light. uSunColor = radiance of a white diffuse surface facing the light
  uSunDir: { value: v3(0.3, 0.6, 0.4).normalize() }, uSunColor: { value: v3(3, 2.7, 2.3) },
  // realm look
  uAmbient: { value: v3(1, 1, 1) },           // multiplier on sky lighting
  uFogColor: { value: v3(1, 1, 1) },          // tint on sky-derived fog colour
  uFog: { value: v4(0.0004, 0.01, 0, 1) },    // density, height falloff, base height, max opacity
  uClearA: { value: v4(0, 0, 0, 0) }, uClearB: { value: v4(0, 0, 0, 0) }, // a box of clear air: min corner + how clear (0 off … 1 no fog inside), max corner
  uFogSun: { value: v4(1, 1, 1, 0.76) },      // rgb = sun in-scatter tint * strength, w = mie g
  uWind: { value: v4(1, 0, 0.6, 0) },         // dir.xz, strength 0..2, gust phase
  // life — the wave of rebirth
  uDrain: { value: v4(0, 0, 0, 1) }, // something drinks the light of a world: centre x, z · how far there still is light · what is left beyond (1 = nothing is missing)
  uWaves: { value: Array.from({ length: MAX_WAVES }, () => v4(0, 0, 0, 0)) }, // xyz centre, w radius (<=0 off)
  uWaveGlow: { value: 0 },                    // brightness of the travelling front
  uLifeBase: { value: 0 }, uLifeOverride: { value: 0 }, uLifeSky: { value: 0 },
  // the Pilgrim
  uPlayer: { value: v3() }, uPlayerVel: { value: v3() }, uEmber: { value: v4(1, 0.62, 0.22, 1) }, // rgb colour, w intensity
  uCall: { value: v4(0, 0, 0, -1) },          // xyz origin of last call, w = seconds since (<0 none)
  // music: x bass, y mid, z high, w beat pulse (1 on beat, decays)
  uAudio: { value: v4() }, uBeat: { value: 0 }, // uBeat = continuous beat count
  // shared textures
  tBlue: { value: null }, tNoise2: { value: null }, tNoise3: { value: null },
  tEnv: { value: null }, tSH: { value: null },
  tExpo: { value: null }, uExpoK: { value: 1 },  // what the meter chose for the last picture (z of its one texel) and the grade's own exposure: for the few things that keep their colour in any light
  tDepth: { value: null },                    // linear view-space depth (R32F, metres, sky = 1e5)
  tShadow: { value: null }, uShadowVP: { value: [m4(), m4(), m4(), m4()] },
  uShadowSplit: { value: v4(12, 48, 220, 900) }, uShadowInfo: { value: v4(1 / 4096, 2048, 1, 0) },
  tHeight: { value: null },                   // terrain: R height, GB slope, A free
  tTerrainSun: { value: null },               // terrain shadow volume: R shadow top height, G softness
  uTerrain: { value: v4(4096, 1 / 4096, 0, 0) }, // world size, 1/size, has terrain, water level
  uWaterY: { value: -1e4 },
  uMirrorPass: { value: 0 },
};

// JS-side frame state (plain numbers, handy for gameplay code)
export const F = { time: 0, dt: 1 / 60, frame: 0, test: false, quality: null, engine: null, world: null, audio: null };

export const G_DECL = /* glsl */`
uniform float uTime, uDt, uFrame;
uniform vec4 uRes, uOutRes;
uniform mat4 uVPJ, uVP, uPrevVP, uInvVPJ, uInvVP, uViewM, uProjM;
uniform vec3 uCam, uPrevCam, uCamFwd, uCamRight, uCamUp;
uniform vec4 uProjInfo; uniform vec2 uJitter, uJitterWas;
uniform vec3 uSunDir, uSunColor, uAmbient, uFogColor;
uniform vec4 uFog, uFogSun, uWind, uClearA, uClearB;
uniform vec4 uWaves[${MAX_WAVES}]; uniform float uWaveGlow, uLifeBase, uLifeOverride, uLifeSky; uniform vec4 uDrain;
uniform vec3 uPlayer, uPlayerVel; uniform vec4 uEmber, uCall;
uniform vec4 uAudio; uniform float uBeat;
uniform sampler2D tBlue, tNoise2, tDepth, tSH, tShadow, tHeight, tTerrainSun;
uniform sampler3D tNoise3; uniform samplerCube tEnv;
uniform mat4 uShadowVP[4]; uniform vec4 uShadowSplit, uShadowInfo, uTerrain;
uniform float uWaterY, uMirrorPass;
`;

export { v2, v3, v4, m4 };
