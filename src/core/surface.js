// makeSurface(): one description of a surface → G-buffer, shadow and mirror-world materials.
import * as THREE from 'three';
import { G, G_DECL } from './globals.js';
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF, MODEL_DEFS } from '../glsl/common.js';
import { room, ROOM_GLSL } from './room.js';

const VARY = (d, extra) => `${d} vec3 vWP; ${d} vec3 vN; ${d} vec4 vClip; ${d} vec4 vPrevClip; ${d} vec2 vUV; ${d} vec4 vC;\n${extra ? extra.split(';').map(s => s.trim()).filter(Boolean).map(s => /^flat\b/.test(s) ? `flat ${d} ${s.slice(5)};` : `${d} ${s};`).join('\n') : ''}\n`;

const VS = (o, shadow) => /* glsl */`${PRECISION}${MODEL_DEFS}${shadow ? '#define SHADOW_PASS\n' : ''}
${G_DECL}
in vec3 position; in vec3 normal; in vec2 uv;
${o.attributes || ''}
uniform mat4 modelMatrix; uniform mat4 uPrevModel;
${COMMON}
${VARY('out', o.varyings)}
${o.vertexPars || ''}
void main(){
  vec3 P = (modelMatrix*vec4(position, 1.)).xyz;          // world position
  vec3 N = normalize(mat3(modelMatrix)*normal);            // world normal
  vec3 PP = (uPrevModel*vec4(position, 1.)).xyz;           // world position LAST frame
  vUV = uv; vC = vec4(0);
  ${o.vertex || ''}
  vWP = P; vN = N; vClip = uVP*vec4(P, 1.); vPrevClip = uPrevVP*vec4(PP, 1.);
  gl_Position = uVPJ*vec4(P, 1.);
}`;

const SURF = /* glsl */`
struct Surface { vec3 albedo; vec3 N; float rough; float metal; float ao; vec3 emissive; float model; float param; float param2; };
`;

const FS_HEAD = (o, kind) => /* glsl */`${PRECISION}${MODEL_DEFS}#define ${kind}\n
${G_DECL}
${COMMON}
${VARY('in', o.varyings)}
${SURF}
#define FRONT (gl_FrontFacing != (uMirrorPass > .5))
${o.fragmentPars || ''}
void surfaceMain(inout Surface s, vec3 V){
  ${o.surface || ''}
}
Surface evalSurface(vec3 V){
  Surface s; s.albedo = vec3(.5); s.N = normalize(vN); s.rough = .6; s.metal = 0.; s.ao = 1.; s.emissive = vec3(0); s.model = M_LIT; s.param = 0.; s.param2 = 0.;
  ${o.doubleSided ? 'if (!FRONT) s.N = -s.N;' : ''}
  surfaceMain(s, V); return s; }
`;

const FS_G = o => /* glsl */`${FS_HEAD(o, 'GBUFFER_PASS')}
layout(location=0) out vec4 gA; layout(location=1) out vec4 gB; layout(location=2) out vec4 gC; layout(location=3) out vec4 gD;
void main(){
  vec3 V = normalize(uCam-vWP); Surface s = evalSurface(V); { float l = dot(s.N, s.N); if (!(l > 1e-8 && l < 1e8)) s.N = V; } // a normal that is none would burn a hole into the light
  // Specular anti-aliasing (Tokuyoshi–Kaplanyan): widen roughness where the normal varies inside the pixel
  vec3 dx = dFdx(s.N), dy = dFdy(s.N); float kr = min(.18, .25*(dot(dx,dx)+dot(dy,dy)));
  s.rough = clamp(sqrt(sqrt(saturate(pow(max(s.rough, .02), 4.) + kr))), .03, 1.);
  gA = vec4(sqrt(saturate(s.albedo)), saturate(s.ao));
  gB = vec4(octE(normalize(s.N)), s.rough, s.metal);
  gC = vec4(max(s.emissive, vec3(0)), s.param2);
  gD = vec4((vClip.xy/vClip.w - vPrevClip.xy/vPrevClip.w)*.5, s.param, s.model);
}`;

const FS_SHADOW = o => /* glsl */`${FS_HEAD(o, 'SHADOW_FRAG')}
layout(location=0) out vec4 o_;
void main(){ ${o.alphaTest ? 'evalSurface(normalize(uCam-vWP));' : ''} o_ = vec4(1); }`;

export const SHADE_LITE = /* glsl */`
// one-pass lighting used inside mirrors (and by transparent things)
vec3 shadeLite(Surface s, vec3 P, vec3 V){
  if (s.model > 5.5) return s.emissive;
  vec3 N = s.N; float nl = dot(N, uSunDir), nv = max(abs(dot(N, V)), .03); float a = max(s.rough*s.rough, .002);
  vec3 H = normalize(uSunDir+V); vec3 f0 = mix(vec3(.04), s.albedo, s.metal); vec3 kd = s.albedo*(1.-s.metal);
  vec3 sh = terrainSun(P)*shaftTint(P); float wrap = s.model == M_FOLIAGE ? s.param : 0.;
  vec3 c = kd*uSunColor*sh*(saturate(nl) + wrap*saturate(-nl)*.8);
  c += uSunColor*sh*PI*saturate(nl)*D_GGX(saturate(dot(N,H)), a)*V_Smith(nv, saturate(nl)+1e-4, a)*F_Schlick(f0, saturate(dot(V,H)));
  c += kd*roomIrr(shIrr(N)*uAmbient, P, N)*s.ao;
  vec2 e = envBRDF(nv, s.rough); vec3 R = reflect(-V, N);
  c += roomSpec(textureLod(tEnv, R, s.rough*5.).rgb*uAmbient, P, R, s.rough)*(f0*e.x+e.y)*s.ao*smoothstep(-.4, .2, R.y);
  vec3 L = uPlayer+vec3(0,1.1,0)-P; float d2 = dot(L,L); L *= inversesqrt(d2);
  c += kd*uEmber.rgb*uEmber.w*saturate(dot(N,L))*(1./(1.+d2*.35));
  return c + s.emissive; }
`;

const FS_MIRROR = o => /* glsl */`${FS_HEAD(o, 'MIRROR_FRAG')}
layout(location=0) out vec4 o_;
${SH_EVAL}${FOG}${BRDF}${ROOM_GLSL()}${SHADE_LITE}
void main(){ if (vWP.y < uWaterY-.02) discard; vec3 V = normalize(uCam-vWP); Surface s = evalSurface(V);
  o_ = vec4(applyFog(shadeLite(s, vWP, V), uCam, vWP), 1.); }`;

let uid = 0;
/**
 * @param o.name        string
 * @param o.vertex      GLSL body. May modify: P (world pos), N (world normal), PP (previous-frame world pos), vUV, vC. Reads position, normal, uv.
 * @param o.vertexPars  GLSL declarations/functions for the vertex stage
 * @param o.attributes  extra `in` declarations (e.g. "in vec4 iPos;")
 * @param o.varyings    extra varyings, "vec3 vFoo; float vBar; flat float vId"
 * @param o.surface     GLSL body. Fill `s` (Surface). Reads vWP, vN, vUV, vC, V. May `discard` (set alphaTest:true so shadows do too)
 * @param o.fragmentPars, o.uniforms, o.defines, o.side, o.doubleSided, o.alphaTest, o.shadow (default true), o.mirror (default true)
 * @returns { material, shadowMaterial, mirrorMaterial, uniforms }
 */
export function makeSurface(o) {
  const own = o.uniforms || {}; const uniforms = { ...G, ...room.uniforms, uPrevModel: { value: new THREE.Matrix4() }, ...own };
  const side = o.doubleSided ? THREE.DoubleSide : (o.side ?? THREE.FrontSide);
  const mk = (tag, vs, fs, extra) => new THREE.RawShaderMaterial({ name: `${o.name || 'surf' + uid++}:${tag}`, glslVersion: THREE.GLSL3, defines: { ...(o.defines || {}) }, uniforms, vertexShader: vs, fragmentShader: fs, side, ...extra });
  const out = { uniforms: own, all: uniforms, name: o.name };
  out.material = mk('g', VS(o, false), FS_G(o), { depthTest: true, depthWrite: true });
  out.shadowMaterial = o.shadow === false ? null : mk('s', VS(o, true), FS_SHADOW(o), { side: o.shadowSide ?? THREE.DoubleSide, colorWrite: false });
  out.mirrorMaterial = o.mirror === false ? null : mk('m', VS(o, false), FS_MIRROR(o), { side: side === THREE.DoubleSide ? side : (side === THREE.FrontSide ? THREE.BackSide : THREE.FrontSide) });
  out.dispose = () => { out.material.dispose(); out.shadowMaterial?.dispose(); out.mirrorMaterial?.dispose(); };
  return out;
}

const _m = new THREE.Matrix4();
/** Attach a surface to geometry. opts: { shadow, mirror, dynamic, cull, instances } */
export function surfaceMesh(geometry, surf, opts = {}) {
  const m = new THREE.Mesh(geometry, surf.material);
  m.userData.surf = surf; m.userData.shadow = opts.shadow !== false && !!surf.shadowMaterial; m.userData.mirror = opts.mirror !== false && !!surf.mirrorMaterial;
  m.userData.dynamic = !!opts.dynamic; m.frustumCulled = opts.cull !== false; m.userData.prev = new THREE.Matrix4(); m.userData.first = true;
  if (opts.name) m.name = opts.name;
  m.onBeforeRender = function () { // previous-frame matrix for motion vectors (works for shared materials)
    const u = surf.all.uPrevModel.value; const src = m.userData.dynamic && !m.userData.first ? m.userData.prev : m.matrixWorld;
    if (!u.equals(src)) { u.copy(src); } if (m.material.uniforms) m.material.uniformsNeedUpdate = true;
  };
  return m;
}
export function endFrameMatrices(root) { root.traverseVisible(o => { if (o.userData.dynamic) { o.userData.prev.copy(o.matrixWorld); o.userData.first = false; } }); }

/** Transparent / glowing things drawn in HDR after lighting. frag writes `o` (premultiplied rgb + alpha). blend: 'add' | 'over' */
export function makeFX(o) {
  const add = (o.blend || 'add') === 'add';
  return new THREE.RawShaderMaterial({
    name: o.name || 'fx', glslVersion: THREE.GLSL3, defines: o.defines || {}, uniforms: { ...G, ...(o.uniforms || {}) },
    vertexShader: `${PRECISION}${G_DECL}\nin vec3 position; in vec3 normal; in vec2 uv;\n${o.attributes || ''}\nuniform mat4 modelMatrix;\n${COMMON}\nout vec3 vWP; out vec2 vUV; out float vZ;\n${VARYX('out', o.varyings)}\n${o.vertexPars || ''}\nvoid main(){ vec3 P = (modelMatrix*vec4(position,1.)).xyz; vUV = uv;\n${o.vertex || ''}\n vWP = P; gl_Position = uVPJ*vec4(P,1.); vZ = gl_Position.w; }`,
    fragmentShader: `${PRECISION}${G_DECL}\n${COMMON}\nin vec3 vWP; in vec2 vUV; in float vZ;\n${VARYX('in', o.varyings)}\nlayout(location=0) out vec4 o;\n${SH_EVAL}${FOG}\n// 0..1 fade where the sprite touches solid things\nfloat softFade(float k){ return saturate((linZ(gl_FragCoord.xy*uRes.zw)-vZ)/k); }\n${o.fragmentPars || ''}\nvoid main(){\n${o.fragment}\n}`,
    transparent: true, depthWrite: false, depthTest: o.depthTest !== false, side: o.side ?? THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: add ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, // alpha accumulates = "reactive" mask for TAA
  });
}
const VARYX = (d, extra) => extra ? extra.split(';').map(s => s.trim()).filter(Boolean).map(s => /^flat\b/.test(s) ? `flat ${d} ${s.slice(5)};` : `${d} ${s};`).join('\n') : '';
