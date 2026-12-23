// Deferred resolve: key light with PCSS + contact shadows, sky irradiance/reflections, screen-space bounce,
// foliage transmission, cloth sheen, glittering sand, clear-coat thin film, subsurface. Then many small lights.
import * as THREE from 'three';
import { Pass } from '../core/fsq.js';
import { G, G_DECL } from '../core/globals.js';
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF, MODEL_DEFS } from '../glsl/common.js';
import { SHADOW_GLSL } from './shadows.js';
import { GI_GLSL, GI_UNIFORMS } from './gi.js';
import { room, ROOM_GLSL } from '../core/room.js';

export const GBUF_READ = /* glsl */`
uniform sampler2D gA, gB, gC, gD;
struct GB { vec3 albedo; float ao; vec3 N; float rough; float metal; vec3 emissive; float param2; vec2 vel; float param; float model; };
GB readG(ivec2 p){ GB g; vec4 a = texelFetch(gA, p, 0), b = texelFetch(gB, p, 0), c = texelFetch(gC, p, 0), d = texelFetch(gD, p, 0);
  g.albedo = a.rgb*a.rgb; g.ao = a.a; g.N = octD(b.xy); g.rough = b.z; g.metal = b.w; g.emissive = c.rgb; g.param2 = c.a; g.vel = d.xy; g.param = d.z; g.model = floor(d.w+.5); return g; }
`;
export const SHADE = /* glsl */`
// direct light from direction L with radiance E (radiance of a white diffuse surface facing it)
vec3 shadeDirect(GB g, vec3 V, vec3 L, vec3 E, float sh, float thick){
  vec3 N = g.N; float nl = dot(N,L), nv = max(abs(dot(N,V)), .02); vec3 H = normalize(L+V); float nh = saturate(dot(N,H)), vh = saturate(dot(V,H)); float a = max(g.rough*g.rough, .0015);
  vec3 kd = g.albedo*(1.-g.metal), f0 = mix(vec3(.04), g.albedo, g.metal); float s = saturate(nl); vec3 c;
  if (g.model == M_CLOTH){ float D = D_Charlie(nh, g.rough); float Vv = 1./(4.*(s+nv-s*nv)+1e-3); return E*sh*(kd*s*(1.-.4*g.param) + mix(vec3(1), g.albedo*2.5, .6)*g.param*D*Vv*s*1.2); }
  float wrap = g.model == M_SSS ? .45*g.param : 0.; float dl = saturate((nl+wrap)/((1.+wrap)*(1.+wrap)));
  c = kd*dl; if (g.model == M_SSS) c *= mix(vec3(1), vec3(1., .55, .32), (1.-saturate(nl*1.4))*g.param*.7);
  if (g.model == M_CLEARCOAT){ f0 = mix(f0, thinFilm(vh, 220.+520.*g.param), .85*g.param2+.15); }
  vec3 F = F_Schlick(f0, vh); c += F*(PI*D_GGX(nh, a)*V_Smith(nv, s+1e-4, a)*s);
  if (g.model == M_CLEARCOAT) c += (.04+.96*pow5(1.-vh))*PI*D_GGX(nh, .003)*V_Smith(nv, s+1e-4, .003)*s*.6;
  c *= sh;
  if (g.model == M_FOLIAGE){ float back = saturate(-nl)*.7 + .3*saturate(.5-nl*.5); float vl = pow(saturate(dot(V, -normalize(L+N*.35))), 4.); vec3 k = g.albedo/max(max(g.albedo.r, max(g.albedo.g, g.albedo.b)), 1e-3); k = mix(pow(k, vec3(.7)), vec3(1.05,1.15,.55), smoothstep(.02, .30, k.g-max(k.r, k.b))); c += g.albedo*k*g.param*(back+vl*1.6)*mix(sh, 1., .12)*thick; } // light that went through a leaf has met its colour twice; green lets the yellow through as well
  return E*c; }
`;
export class LightingPass {
  constructor(engine) {
    this.engine = engine; this.u = { gA: { value: null }, gB: { value: null }, gC: { value: null }, gD: { value: null }, tAO: { value: null }, tRefl: { value: null }, uRefl: { value: 0 }, uGI: { value: 1 } };
    this.setRealm();
    // ---- many lights: instanced spheres, only covered pixels are shaded
    this.max = 256; const g = new THREE.InstancedBufferGeometry(); const s = new THREE.IcosahedronGeometry(1.12, 1); g.index = s.index; g.setAttribute('position', s.attributes.position);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.instanceCount = 0; this.geo = g;
    const mat = new THREE.RawShaderMaterial({ name: 'lights', glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u }, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${PRECISION}${G_DECL}\nin vec3 position; in vec4 iPos, iCol; flat out vec4 vP, vL; void main(){ vP = iPos; vL = iCol; gl_Position = uVPJ*vec4(iPos.xyz+position*iPos.w, 1.); }`,
      fragmentShader: `${PRECISION}${G_DECL}${COMMON}${MODEL_DEFS}${BRDF}${GBUF_READ}${SHADE}${FOG}\nflat in vec4 vP, vL; layout(location=0) out vec4 o;
        void main(){ ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; if (z > 9e4) discard; vec3 P = worldFrom(gl_FragCoord.xy*uRes.zw, z); vec3 L = vP.xyz-P; float d2 = dot(L,L), r2 = vP.w*vP.w; if (d2 > r2) discard;
          GB g = readG(px); if (g.model == M_UNLIT) discard; float at = sq(saturate(1.-sq(d2/r2)))/(d2+.04); L *= inversesqrt(d2+1e-5); o = vec4(shadeDirect(g, normalize(uCam-P), L, vL.rgb*at, 1., 1.)*mix(1., g.ao, .5)*(1.-fogAmount(uCam, P)), 0.); }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
  }
  /** compiled per realm: a realm may shape its light (core/room.js) */
  setRealm() {
    if (this.pass && this.was === room.glsl) return; this.was = room.glsl; this.pass?.dispose();
    this.pass = new Pass('lighting', { uniforms: { ...this.u, ...GI_UNIFORMS, ...room.uniforms }, frag: `${MODEL_DEFS}${GBUF_READ}${SH_EVAL}${FOG}${BRDF}${SHADOW_GLSL}${GI_GLSL}${ROOM_GLSL()}${SHADE}
      uniform sampler2D tAO, tRefl; uniform float uGI, uRefl;
      // short screen-space ray towards the light: grounds feet, grass, pebbles
      float contact(vec3 P, vec3 N, float z, float n){ float len = clamp(z*.035, .12, 1.6); vec3 ro = P + N*(.004+z*.0009); float sh = 1.; const int S = 10;
        for (int i=0;i<S;i++){ float t = len*(float(i)+n)/float(S); vec4 q = uVPJ*vec4(ro+uSunDir*t, 1.); vec2 uv = q.xy/q.w*.5+.5; if (any(lessThan(uv, vec2(0)))||any(greaterThan(uv, vec2(1)))) break; float d = q.w - linZ(uv); if (d > .004+z*.0012 && d < .12+z*.02){ sh = smoothstep(.5, 1., t/len)*.7; break; } }
        return sh; }
      void main(){
        ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; if (z > 9e4){ o = vec4(0); return; }
        GB g = readG(px); vec3 P = worldFrom(vUV, z), V = normalize(uCam-P); if (g.model == M_UNLIT){ o = vec4(mix(applyFog(g.emissive, uCam, P), g.emissive, g.param), 0.); return; } // param: how little the haze between us and it matters
        vec4 bn = blueT(px);
        // joint-bilateral upsample of half-res AO + bounce
        vec4 ag = vec4(0); float aw = 0.; vec2 hs = vec2(textureSize(tAO, 0)); vec2 f = vUV*hs-.5; ivec2 b = ivec2(floor(f)); vec2 fr = fract(f);
        for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1, i>>1), ivec2(0), ivec2(hs)-1); float w = ((i&1)==1?fr.x:1.-fr.x)*((i>>1)==1?fr.y:1.-fr.y)+.02; float dz = abs(linZ((vec2(q)+.5)/hs)-z); w *= exp(-dz/(z*.015+.01)); ag += texelFetch(tAO, q, 0)*w; aw += w; }
        ag /= max(aw, 1e-4); if (aw < 1e-3) ag = vec4(0,0,0,1);
        float vis = min(g.ao, ag.a); vec3 aoC = max(vec3(vis), pow(vec3(vis), 1.+1.5*(1.-saturate(g.albedo)))); // coloured multi-bounce AO
        float nl = dot(g.N, uSunDir); float land = terrainSun(P);
        float sh = land; if (sh > .01 && (nl > -.02 || g.model == M_FOLIAGE)){ sh *= sunShadow(P, g.N, bn.x); if (sh > .01 && nl > 0.) sh *= contact(P, g.N, z, bn.y); }
        vec3 c = shadeDirect(g, V, uSunDir, uSunColor*shaftTint(P), sh, 1.);
        // sky
        vec3 kd = g.albedo*(1.-g.metal), f0 = mix(vec3(.04), g.albedo, g.metal); float nv = max(abs(dot(g.N, V)), .02); vec3 R = reflect(-V, g.N);
        if (g.model == M_CLEARCOAT) f0 = mix(f0, thinFilm(nv, 220.+520.*g.param), .85*g.param2+.15);
        vec3 irr = roomIrr(giIrr(P, g.N, V), P, g.N); if (g.model == M_FOLIAGE) irr = mix(irr, roomIrr(giIrr(P, -g.N, V), P, -g.N), .35*g.param);
        c += kd*irr*aoC; c += kd*ag.rgb*uGI;
        vec2 e = envBRDF(nv, g.rough); vec3 Fe = f0*e.x+e.y; Fe *= 1.+f0*(1./max(e.x+e.y, .05)-1.); // multi-scatter energy compensation
        float so = saturate(pow(nv+vis, exp2(-16.*g.rough-1.))-1.+vis); vec3 Rr = normalize(mix(R, g.N, g.rough*g.rough*.6)); float hor = saturate(1.+dot(Rr, g.N)*1.2); hor *= hor;
        vec3 spec = roomSpec(textureLod(tEnv, Rr, g.rough*5.).rgb*uAmbient, P, Rr, g.rough); if (uRefl > .5){ vec4 rf = textureLod(tRefl, vUV, 0.); spec = mix(spec, rf.rgb, rf.a); } c += spec*Fe*so*hor*mix(1., .35, step(M_CLOTH, g.model)*step(g.model, M_CLOTH));
        if (g.model == M_CLEARCOAT) c += roomSpec(textureLod(tEnv, R, .4).rgb*uAmbient, P, R, .05)*(.04+.96*pow5(1.-nv))*so;
        if (g.model == M_CLOTH) c += irr*g.param*pow5(1.-nv)*.55*vis;
        if (g.model == M_SAND){ // glints: sparse mirror grains that flash as you move
          vec3 q = P*vec3(190.); float fade = exp(-z*.045); vec3 cell = floor(q); vec3 h = hash33(cell); vec3 gn = normalize(g.N + (h-.5)*1.15); float s = pow(saturate(dot(gn, normalize(uSunDir+V))), 900.)*step(.55, h.x); c += uSunColor*s*sh*fade*22.*g.param; }
        // the ember we carry
        vec3 Le = uPlayer+vec3(0.,1.25,0.)-P; float d2 = dot(Le,Le); if (uEmber.w > 0. && d2 < 900.){ Le *= inversesqrt(d2); float at = uEmber.w/(1.+d2*.9)*sq(saturate(1.-d2/900.)); c += shadeDirect(g, V, Le, uEmber.rgb*at, 1., 1.)*mix(1., vis, .5); }
        c += uEmber.rgb*callAt(P)*(.25+g.albedo)*2.2; // the call washes over things
        c += g.emissive; o = vec4(applyFog(c, uCam, P), 0.); }` });
  }
  render(t) {
    const u = this.u, r = this.engine.renderer; [u.gA.value, u.gB.value, u.gC.value, u.gD.value] = t.gbuf.textures; u.tAO.value = this.engine.passes.ao.texture; const rf = this.engine.passes.reflections; u.uRefl.value = rf.enabled && rf.texture ? 1 : 0; u.tRefl.value = rf.texture; this.pass.render(r, t.hdr);
    const L = this.engine.lights, cam = this.engine.camera.position; let n = 0; const list = L.length > this.max ? [...L].sort((a, b) => a.pos.distanceToSquared(cam) - b.pos.distanceToSquared(cam)).slice(0, this.max) : L;
    for (const l of list) { if (!(l.intensity > 0)) continue; const k = l.intensity; this.aPos.setXYZW(n, l.pos.x, l.pos.y, l.pos.z, l.radius); this.aCol.setXYZW(n, l.color.r * k, l.color.g * k, l.color.b * k, 0); n++; }
    this.geo.instanceCount = n; if (n) { this.aPos.needsUpdate = this.aCol.needsUpdate = true; r.setRenderTarget(t.hdr); r.render(this.scene, this.engine.camera); }
  }
}
