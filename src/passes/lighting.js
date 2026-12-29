// Deferred resolve: key light with PCSS + contact shadows, soft light and reflections from the probes (gi.js) and the sky, screen-space bounce,
// foliage transmission, cloth sheen, glittering sand, clear-coat thin film, subsurface. Then many small lights, and the halo: a ring of light.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G, G_DECL } from '../core/globals.js';
import { PRECISION, COMMON, SH_EVAL, FOG, BRDF, MODEL_DEFS } from '../glsl/common.js';
import { SHADOW_GLSL, SUN_GLSL } from './shadows.js';
import { CLOUD_SHADOW } from '../glsl/sky/clouds.js';
import { GI_GLSL, GI_UNIFORMS, SOFT_GLSL } from './gi.js';
import { room, ROOM_GLSL } from '../core/room.js';

export const GBUF_READ = /* glsl */`
uniform sampler2D gA, gB, gC, gD;
struct GB { vec3 albedo; float ao; vec3 N; float rough; float metal; vec3 emissive; float param2; vec2 vel; float param; float model; float ink; };
GB readG(ivec2 p){ GB g; vec4 a = texelFetch(gA, p, 0), b = texelFetch(gB, p, 0), c = texelFetch(gC, p, 0), d = texelFetch(gD, p, 0);
  g.albedo = a.rgb*a.rgb; g.ao = a.a; g.N = octD(b.xy); g.rough = b.z; g.metal = b.w; g.emissive = c.rgb; g.param2 = c.a; g.vel = d.xy; g.param = d.z; g.model = floor(d.w+.5); g.ink = 0.; if (g.param < -5.) { g.param += 10.; g.ink = 1.; } return g; }
// ink, paper and blood-red silk answer to the light of a world, hardly to its colour (param-10 in the g-buffer)
vec3 own(vec3 c, vec3 alb, float metal){ return mix(alb*(lum(c)/max(lum(alb), 1e-5)), c, .20+.30*metal); } // leaf gold mirrors more of the world's colour than lacquer or cloth does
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
/** Light from a glowing ring, in closed form: no samples, no noise. uRing: centre + strength · axis + radius · head + radius (it stands in the way).
 *  Along a circle the sum of 1/d² is TAU·R/(nearest · farthest distance), and the sum of direction/d is a plain vector (inside the ring's plane it is zero, like the field in a hollow wire). */
export const RING_LIGHT = /* glsl */`
uniform vec4 uRing[3]; const vec3 RING_C = vec3(1., .515, .114);
vec3 ringLight(GB g, vec3 P, vec3 V, float vis){
  vec3 C = uRing[0].xyz, A = uRing[1].xyz, N = g.N, d = C-P; float R = uRing[1].w, h = dot(d, A); vec3 q = d-A*h; float r2 = max(dot(q, q), 1e-5), a = r2+h*h+R*R, s = sqrt(max(a*a-4.*R*R*r2, 1e-6));
  vec3 M = (q*((2.*r2+s-a)/(2.*r2))+A*h)/sqrt(s); float m2 = min(dot(M, M), 1.), I = uRing[0].w*sq(saturate(1.-sq(dot(d, d)/11.6))); if (I < 1e-4) return vec3(0); // M: where the light comes from on average; its length says how much the ring agrees
  vec3 e = -q*inversesqrt(r2), w = cross(A, e); float lit = 0., sum = 0.;
  for (int i = 0; i < 4; i++){ vec3 l = C+R*(i == 0 ? e : i == 1 ? w : i == 2 ? -w : -e)-P; float l2 = dot(l, l), len = sqrt(l2), t, k = 1./(l2+.01); l /= len; t = dot(uRing[2].xyz-P, l); float near = length(P+l*clamp(t, 0., len)-uRing[2].xyz); lit += k*(1.-(1.-smoothstep(uRing[2].w*.55, uRing[2].w*1.35, near))*smoothstep(0., .07, t)*smoothstep(0., .05, len-t)); sum += k; }
  bool cloth = g.model == M_CLOTH; float nv = max(abs(dot(N, V)), .02), wr = cloth ? .22 : g.model == M_SSS ? .4*g.param : 0., x = (dot(N, M)+wr)/(1.+wr), E = .5*(x+sqrt(x*x+(1.-m2)*.25+1e-4))*TAU*R/(s+.012); vec3 c;
  if (cloth){ vec3 L = normalize(M+1e-4), H = normalize(L+V); float nh = saturate(dot(N, H)), nl = saturate(x); E *= 3.1/(1.+1.15*E); // dark wool still scatters a little of any light, most of all where it turns away from the eye: that draws the folds. Close to the ring it saturates, so the light carries down to the hem
    c = (g.albedo+vec3(.016, .013, .011)+vec3(.200, .160, .140)*pow(1.-nv, 1.6))*E+mix(vec3(1), g.albedo*2.5, .6)*(g.param*D_Charlie(nh, g.rough)/(4.*(nl+nv-nl*nv)+.05)*1.2*E); }
  else { vec3 f0 = mix(vec3(.04), g.albedo, g.metal), Rv = reflect(-V, N); if (g.model == M_CLEARCOAT) f0 = max(f0, vec3(.05)); float ra = dot(Rv, A), tt = h/(abs(ra) < 1e-3 ? 1e-3 : ra); vec3 y = (tt > 0. ? Rv*tt : Rv*4.)-d; y -= A*dot(y, A); // the point of the ring this mirror sees best
    vec3 l = d+y*(R*inversesqrt(dot(y, y)+1e-6)); float l2 = dot(l, l); vec3 L = l*inversesqrt(l2), H = normalize(L+V); float ro = max(g.rough*g.rough, .012), nl = saturate(dot(N, L)), vh = saturate(dot(V, H)); vec3 F = F_Schlick(f0, vh);
    c = g.albedo*(1.-g.metal)*E+F*(PI*D_GGX(saturate(dot(N, H)), ro)*V_Smith(nv, nl+1e-4, ro)*nl*min(TAU*R, 4.7*ro*sqrt(l2)+.01)/(l2+.01)); }
  return c*RING_C*(I*lit/sum*mix(1., vis, .75)); }
`;
/** What glows lights what stands beside it: a crack its stone, a sign its wall, a seam of gold the cloth around it. Three looks at a small picture of all that glows, each four times as wide as the last. Every look also tells where in space its light sits */
export const GLOW_LIGHT = /* glsl */`
uniform sampler2D tGlow;
// all that glows around this pixel (a: its distance), and at: where most of it is, as a part of the picture. A soft B-spline over nine texels, weighed one by one: taps between them would be cheaper, but could not say where their light came from, and every border between texels would show
vec4 glowAt(int l, out vec2 at){ ivec2 n = textureSize(tGlow, l); vec2 p = vUV*uRes.xy/8./vec2(textureSize(tGlow, 0))*vec2(n), b = floor(p), f = p-b, wa = .5*(1.-f)*(1.-f), wc = .5*f*f, wb = 1.-wa-wc; vec4 t = vec4(0); at = vec2(0);
  for (int j=0;j<9;j++){ vec2 o = vec2(j%3-1, j/3-1), w = mix(mix(wa, wb, step(-.5, o)), wc, step(.5, o)); vec4 v = texelFetch(tGlow, clamp(ivec2(b+o), ivec2(0), n-1), l)*(w.x*w.y); t += v; at += (o+.5-f)*(v.r+v.g+v.b); }
  float all = max(t.r+t.g+t.b, 1e-5); at /= all*vec2(n); t.a = exp2(t.a/all)-1.; return t; }
vec3 glowLight(vec3 P, vec3 N, float z){ vec3 c = vec3(0); vec2 m1 = 2.*z*uProjInfo.xy, at; float px = m1.y*uRes.w*8., much = 1.; vec3 fw = (P-uCam)/z;
  for (int i=0;i<3;i++, much *= .55){ vec4 t = glowAt(i*2, at); if (t.r+t.g+t.b < 1e-4) continue; float R = px*float(1 << i*2), dz = t.a-z; dz *= smoothstep(.005, .02, abs(dz)/z); // half floats know that distance to half a percent
    vec3 D = uCamRight*(at.x*m1.x)+uCamUp*(at.y*m1.y)+fw*dz; // from here to the middle of that light
    c += t.rgb*(much*clamp(.42+.58*dot(N, D)/(length(D)+R*.4), .08, 1.)/(1.+sq(dz/(R*1.5+.02)))); }
  return c; }`;
export class LightingPass {
  constructor(engine) {
    this.engine = engine; this.u = { gA: { value: null }, gB: { value: null }, gC: { value: null }, gD: { value: null }, tAO: { value: null }, tRefl: { value: null }, uRefl: { value: 0 }, uGI: { value: 1 }, tSun: { value: null }, uSunOn: { value: 0 }, tGlow: { value: null }, uRing: { value: [new THREE.Vector4(), new THREE.Vector4(0, 0, 1, .24), new THREE.Vector4(0, 0, 0, .1)] } };
    // how much of the sun every pixel sees: r soft shadow × land × clouds (square root) · g contact · b width of the soft edge, pixels / 24
    this.sunPass = new Pass('sun', { uniforms: this.u, frag: `${MODEL_DEFS}${SHADOW_GLSL}${SUN_GLSL}${CLOUD_SHADOW}
      uniform sampler2D gB, gD;
      // short screen-space ray towards the light: grounds feet, grass, pebbles. What it meets must rise above the plane it starts from, or a dune in grazing light would shadow itself, pixel by pixel
      float contact(vec3 P, vec3 N, float z, float n){ float far = smoothstep(80., 35., z); if (far <= 0.) return 1.; float len = clamp(z*.035, .12, 1.6), sh = 1.; vec3 ro = P+N*(.004+z*.0009); const int S = 10; ivec2 hi = ivec2(uRes.xy);
        for (int i=0;i<S;i++){ float t = len*(float(i)+n)/float(S); vec4 q = uVPJ*vec4(ro+uSunDir*t, 1.); ivec2 a = ivec2(floor((q.xy/q.w*.5+.5)*uRes.xy)); if (any(lessThan(a, ivec2(0)))||any(greaterThanEqual(a, hi))) break; float zq = texelFetch(tDepth, a, 0).x, d = q.w-zq;
          if (d > .004+z*.0012 && d < .12+z*.02 && dot(worldFrom((vec2(a)+.5)*uRes.zw, zq)-P, N) > .006+z*.0022){ sh = smoothstep(.5, 1., t/len)*.7; break; } }
        return mix(1., sh, far); }
      void main(){ ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; vec3 P = worldFrom(vUV, z); if (z > 9e4){ o = vec4(1., 1., 0., 0.); return; }
        vec3 N = octD(texelFetch(gB, px, 0).xy); float nl = dot(N, uSunDir), sh = terrainSun(P)*cloudShadow(P), ct = 1., pen = 0., known = 1.; vec4 bn = blueT(px);
        if (sh > .004 && (nl > -.02 || floor(texelFetch(gD, px, 0).w+.5) == M_FOLIAGE)){ vec2 s = sunSoft(P, N, z, bn.xz); sh *= s.x; pen = s.y/(z*uProjInfo.y*2.*uRes.w); if (sh > .01 && nl > 0.) ct = contact(P, N, z, (float((px.x & 1)*2+((px.x^px.y) & 1))+fract(uFrame*.618034))*.25); } else if (sh > .004) known = 0.; // turned away: nobody asked, so nobody may believe it
        o = vec4(sqrt(sh), ct, pen > 0. ? clamp(pen/24., .01, 1.) : 0., known); }` });
    // colour, and the logarithm of its distance times its brightness: small pictures of both can be averaged
    this.glowPass = new Pass('glow', { uniforms: this.u, frag: `uniform sampler2D gC;
      void main(){ vec4 s = vec4(0); vec2 c = floor(gl_FragCoord.xy)*8.; for (int i=0;i<16;i++){ vec2 p = min(c+vec2(i & 3, i >> 2)*2.+1., uRes.xy-1.); vec3 l = max(textureLod(gC, p*uRes.zw, 0.).rgb, vec3(0)); l /= 1.+.06*max3(l); s += vec4(l, (l.r+l.g+l.b)*log2(1.+min(texelFetch(tDepth, ivec2(p), 0).x, 9e4))); } o = s/16.; }` });
    this.setRealm();
    // ---- many lights: instanced spheres, only covered pixels are shaded
    this.max = 256; const g = new THREE.InstancedBufferGeometry(); const s = new THREE.IcosahedronGeometry(1.12, 1); g.index = s.index; g.setAttribute('position', s.attributes.position);
    this.aPos = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); this.aCol = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); g.setAttribute('iPos', this.aPos); g.setAttribute('iCol', this.aCol); g.instanceCount = 0; this.geo = g;
    const mat = new THREE.RawShaderMaterial({ name: 'lights', glslVersion: THREE.GLSL3, uniforms: { ...G, ...this.u }, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: `${PRECISION}${G_DECL}\nin vec3 position; in vec4 iPos, iCol; flat out vec4 vP, vL; void main(){ vP = iPos; vL = iCol; gl_Position = uVPJ*vec4(iPos.xyz+position*iPos.w, 1.); }`,
      fragmentShader: `${PRECISION}${G_DECL}${COMMON}${MODEL_DEFS}${BRDF}${GBUF_READ}${SHADE}${FOG}\nflat in vec4 vP, vL; layout(location=0) out vec4 o;
        void main(){ ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; if (z > 9e4) discard; vec3 P = worldFrom(gl_FragCoord.xy*uRes.zw, z); vec3 L = vP.xyz-P; float d2 = dot(L,L), r2 = vP.w*vP.w; if (d2 > r2) discard;
          GB g = readG(px); if (g.model == M_UNLIT) discard; float at = sq(saturate(1.-sq(d2/r2)))/(d2+.04)*(1.+min(g.param, 0.)); /* a negative param: this much of the small lamps passes it by */ L *= inversesqrt(d2+1e-5); g.rough = sqrt(min(g.rough*g.rough+.06*inversesqrt(d2+.01), 1.)); vec3 c = shadeDirect(g, normalize(uCam-P), L, vL.rgb*at, 1., 1.); if (g.ink > .5) c = own(c, g.albedo, g.metal); o = vec4(c*mix(1., g.ao, .5)*(1.-fogAmount(uCam, P)), 0.); }` });
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.mesh);
    // ---- the halo of the one who walks here
    const add = { glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const ring = new THREE.RawShaderMaterial({ ...add, name: 'halo-light', uniforms: { ...G, ...this.u }, vertexShader: `${PRECISION}${G_DECL}\nin vec3 position; uniform vec4 uRing[3]; void main(){ gl_Position = uVPJ*vec4(uRing[0].xyz+position*3.41, 1.); }`, fragmentShader: `${PRECISION}${G_DECL}${COMMON}${MODEL_DEFS}${BRDF}${GBUF_READ}${FOG}${RING_LIGHT}\nuniform sampler2D tAO; layout(location=0) out vec4 o;
      void main(){ ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; if (z > 9e4) discard; vec2 uv = gl_FragCoord.xy*uRes.zw; vec3 P = worldFrom(uv, z), d = uRing[0].xyz-P; if (dot(d, d) > 11.6) discard; GB g = readG(px); if (g.model == M_UNLIT) discard;
        o = vec4(ringLight(g, P, normalize(uCam-P), min(g.ao, textureLod(tAO, uv, 0.).a))*(1.-fogAmount(uCam, P)), 0.); }` });
    const rg = new THREE.BufferGeometry(); rg.index = s.index; rg.setAttribute('position', s.attributes.position); this.ring = new THREE.Mesh(rg, ring); this.ring.frustumCulled = false; this.ringScene = new THREE.Scene(); this.ringScene.add(this.ring);
  }
  /** compiled per realm: a realm may shape its light (core/room.js) */
  setRealm() {
    if (this.pass && this.was === room.glsl) return; this.was = room.glsl; this.pass?.dispose();
    this.pass = new Pass('lighting', { uniforms: { ...this.u, ...GI_UNIFORMS, ...room.uniforms }, frag: `${MODEL_DEFS}${GBUF_READ}${SH_EVAL}${FOG}${BRDF}${GI_GLSL}${ROOM_GLSL()}${SOFT_GLSL}${SHADE}${GLOW_LIGHT}
      uniform sampler2D tAO, tRefl; uniform float uGI, uRefl;
      // Under a black sky a dark thing would vanish. Reflections, and only they, still see a faint cool light from above: metal and worked edges answer it more than stone, a true mirror hardly at all (it shows the black sky), and the sky itself stays black
      float starry(vec3 P){
      #ifdef ROOM_SPEC
        return mix(.42, .05, lifeAt(P)); // between walls, and least of all where neon has taken over
      #else
        return .70;
      #endif
      }
      vec3 seen(Field f, vec3 sky, vec3 P, vec3 R, float rough){
      #ifdef ROOM_SPEC
        return roomSpec(sky, P, R, rough)+giGlow(f, R)*.6*rough;
      #else
        return giSpec(f, sky, R);
      #endif
      }
      uniform sampler2D tSun; uniform float uSunOn;
      // the mask is grainy where an edge is soft; the neighbours on the same plane know the rest. x: sun, y: contact shadow
      vec2 sunMask(ivec2 px, vec3 P, vec3 N, float z, float n){ vec4 c = texelFetch(tSun, px, 0); float r = min(c.b*12., 5.), s = c.r*c.r, w = 1.; if (c.b > 0.){ r = max(r, 1.6); float tol = z*.0035+.012; ivec2 hi = ivec2(uRes.xy)-1;
          for (int i = 0; i < 10; i++){ ivec2 q = clamp(px+ivec2(round(vogel(i, 10, n*TAU)*r)), ivec2(0), hi); vec3 Q = worldFrom((vec2(q)+.5)*uRes.zw, texelFetch(tDepth, q, 0).x); if (abs(dot(Q-P, N)) > tol) continue; vec4 m = texelFetch(tSun, q, 0); if (m.a > .5){ s += m.r*m.r; w++; } } }
        float g = c.g, k = 1.; int f = int(mod(uFrame, 2.))*2-1; for (int i = 1; i < 4; i++){ ivec2 q = clamp(px+ivec2(i & 1, i >> 1)*f, ivec2(0), ivec2(uRes.xy)-1); vec4 m = texelFetch(tSun, q, 0); if (m.a > .5 && abs(dot(worldFrom((vec2(q)+.5)*uRes.zw, texelFetch(tDepth, q, 0).x)-P, N)) < z*.0035+.012){ g += m.g; k++; } } // the short ray starts at one of four places in every block of 2x2: the block together knows them all, and no grain is left
        return vec2(s/w, g/k); }
      // the last hand's breadth, where two things meet: two to nine pixels that the half-size AO is too coarse to see. It puts feet, petals and stones on the ground, and leaves alone what the AO has darkened already. Far away the same pixels would span a metre and scratch every crease of a rock: there it ends
      float touch(ivec2 px, vec3 P, vec3 N, float z){ float m = z*2.*uProjInfo.y*uRes.w, R = clamp(.13/m, 2.6, 9.), rw = R*m, occ = 0.; if (rw > .6) return 1.; ivec2 hi = ivec2(uRes.xy)-1;
        for (int i=0;i<8;i++){ float a = float(i)*2.3561945+.4, r = R*(.36+.64*float(i)/7.); ivec2 q = clamp(px+ivec2(round(vec2(cos(a), sin(a))*r)), ivec2(0), hi); vec3 v = worldFrom((vec2(q)+.5)*uRes.zw, texelFetch(tDepth, q, 0).x)-P; float d2 = dot(v, v); occ += max(dot(N, v)*inversesqrt(d2+1e-8)-.22, 0.)*saturate(1.6-d2/(rw*rw*2.5)); }
        return 1.-min(occ*.36, .62)*(1.-smoothstep(.2, .6, rw)); }
      // a light has a heart: the middle of a strong stroke burns, its rim keeps the colour. Gold turns white with heat, neon and orange glass stay what they are, and where much glows close together all of it is calmer. Lines too fine to have a middle keep out, or they would break into beads
      vec3 heart(vec3 e){ float m = max3(e), top = m, n = 0.; if (m < .12) return e; float big = max(uRes.y/540., 1.); vec2 s = uRes.zw*big*1.2, at; for (int i=0;i<4;i++){ float v = max3(textureLod(gC, vUV+(i < 2 ? vec2(i*2-1, 0) : vec2(0, i*2-5))*s, 0.).rgb); top = max(top, v); n += min(v/m, 1.); }
        float q = (1.+.06*m)/m, body = saturate(max3(textureLod(tGlow, vUV, 0.).rgb)*q), much = smoothstep(.22, .60, max3(glowAt(int(2.5+log2(big)), at).rgb)*q), rim = m/top, warm = saturate(6.7*e.r/m-5.7)*saturate((e.g-e.b)/m*2.2)*smoothstep(.60, .67, (e.g+e.b)/m);
        return mix(e*(.7+.3*rim), mix(e, m*vec3(1., .94, .84), (.54-.28*much)*(.3+.7*warm))*(1.35-.25*much), smoothstep(.74, .97, rim*n*.25)*smoothstep(.25, 1., m))*(.86+.30*body); }
      void main(){
        ivec2 px = ivec2(gl_FragCoord.xy); float z = texelFetch(tDepth, px, 0).x; if (z > 9e4){ o = vec4(0); return; }
        GB g = readG(px); g.emissive = heart(g.emissive); vec3 P = worldFrom(vUV, z), V = normalize(uCam-P); if (g.model == M_UNLIT){ o = vec4(mix(applyFog(g.emissive, uCam, P), g.emissive, g.param), 0.); return; } // param: how little the haze between us and it matters
        vec4 bn = blueT(px);
        // joint-bilateral upsample of half-res AO + bounce
        vec4 ag = vec4(0); float aw = 0.; vec2 hs = vec2(textureSize(tAO, 0)); vec2 f = vUV*hs-.5; ivec2 b = ivec2(floor(f)); vec2 fr = fract(f);
        for (int i=0;i<4;i++){ ivec2 q = clamp(b+ivec2(i&1, i>>1), ivec2(0), ivec2(hs)-1); float w = ((i&1)==1?fr.x:1.-fr.x)*((i>>1)==1?fr.y:1.-fr.y)+.02; float dz = abs(linZ((vec2(q)+.5)/hs)-z); w *= exp(-dz/(z*.015+.01)); ag += texelFetch(tAO, q, 0)*w; aw += w; }
        ag /= max(aw, 1e-4); if (aw < 1e-3) ag = vec4(0,0,0,1);
        float tch = touch(px, P, g.N, z); if (g.model == M_FOLIAGE) tch = mix(1., tch, .5); float vis = min(min(g.ao, ag.a), tch); vec3 aoC = max(vec3(vis), pow(vec3(vis), 1.+1.5*(1.-saturate(g.albedo)))); // coloured multi-bounce AO
        float sh = 0.; if (uSunOn > .5){ vec2 m = sunMask(px, P, g.N, z, bn.z); sh = m.x*m.y*mix(1., tch, .6); }
        vec3 c = shadeDirect(g, V, uSunDir, uSunColor*shaftTint(P), sh, 1.);
        // sky
        vec3 kd = g.albedo*(1.-g.metal), f0 = mix(vec3(.04), g.albedo, g.metal); float nv = max(abs(dot(g.N, V)), .02); vec3 R = reflect(-V, g.N);
        if (g.model == M_CLEARCOAT) f0 = mix(f0, thinFilm(nv, 220.+520.*g.param), .85*g.param2+.15);
        Field gf = giField(P, g.N, V); vec3 irr = softLight(gf, P, g.N); if (g.model == M_FOLIAGE) irr = mix(irr, softLight(gf, P, -g.N), .35*g.param);
        c += kd*irr*aoC; c += kd*ag.rgb*uGI; c += (kd+f0*.15*(1.-.5*g.rough)+.012+.068/(1.+24.*lum(irr)))*glowLight(P, g.N, z)*vis*1.8; // in the dark even black things answer a light
        vec2 e = envBRDF(nv, g.rough); vec3 Fe = f0*e.x+e.y; Fe *= 1.+f0*(1./max(e.x+e.y, .05)-1.); // multi-scatter energy compensation
        float so = saturate(pow(nv+vis, exp2(-16.*g.rough-1.))-1.+vis); vec3 Rr = normalize(mix(R, g.N, g.rough*g.rough*.6)); float hor = saturate(1.+dot(Rr, g.N)*1.2); hor *= hor;
        vec3 spec = seen(gf, textureLod(tEnv, Rr, g.rough*5.).rgb*uAmbient, P, Rr, g.rough); if (uRefl > .5){ vec4 rf = textureLod(tRefl, vUV, 0.); spec = mix(spec, rf.rgb, rf.a); }
        spec += vec3(.42, .60, 1.)*(starry(P)*smoothstep(.06, .46, g.rough)*(1.15-.75*g.rough)*(g.model == M_LIT || g.model == M_CLOTH ? 1. : .3)/(1.+8.*lum(Fe))/(1.+40.*lum(shIrr(vec3(0., 1., 0.))*uAmbient))*(.22+.78*smoothstep(-.6, .8, Rr.y))); c += spec*Fe*so*hor*(g.model == M_CLOTH ? .35 : 1.);
        if (g.model == M_CLEARCOAT) c += seen(gf, textureLod(tEnv, R, .4).rgb*uAmbient, P, R, .05)*(.04+.96*pow5(1.-nv))*so;
        if (g.model == M_CLOTH) c += irr*vis*(g.param*pow(1.-nv, 3.5)*.55+(vec3(.052, .048, .050)+vec3(.30, .26, .25)*pow(1.-nv, 1.8))*saturate(1.-8.*lum(g.albedo))*saturate(1.15-2.*g.param)); // the blackest wool still gives back a little of the sky, most where a fold turns away: a cape by day is dark, not a hole
        if (g.model == M_SAND){ // glints: sparse mirror grains that flash as you move
          vec3 q = P*vec3(190.); float fade = exp(-z*.045); vec3 cell = floor(q); vec3 h = hash33(cell); vec3 gn = normalize(g.N + (h-.5)*1.15); float s = pow(saturate(dot(gn, normalize(uSunDir+V))), 900.)*step(.55, h.x); c += uSunColor*s*sh*fade*22.*g.param; }
        // the ember we carry
        vec3 Le = uPlayer+vec3(0.,1.25,0.)-P; float d2 = dot(Le,Le); if (uEmber.w > 0. && d2 < 900.){ Le *= inversesqrt(d2); float at = uEmber.w/(1.+d2*.9)*sq(saturate(1.-d2/900.)); c += shadeDirect(g, V, Le, uEmber.rgb*at, 1., 1.)*mix(1., vis, .5); }
        if (g.ink > .5) c = own(c, g.albedo, g.metal);
        c += uEmber.rgb*callAt(P)*(.25+g.albedo)*2.2; // the call washes over things
        c += g.emissive; o = vec4(applyFog(c, uCam, P), 0.); }` });
  }
  render(t) {
    const u = this.u, r = this.engine.renderer; [u.gA.value, u.gB.value, u.gC.value, u.gD.value] = t.gbuf.textures; u.tAO.value = this.engine.passes.ao.texture; const rf = this.engine.passes.reflections; u.uRefl.value = rf.enabled && rf.texture ? 1 : 0; u.tRefl.value = rf.texture;
    const e = this.engine, C = G.uSunColor.value, on = Math.max(C.x ?? C.r, C.y ?? C.g, C.z ?? C.b) > .002; u.uSunOn.value = on ? 1 : 0;
    if (on) { if (this.sun?.width !== e.w || this.sun.height !== e.h) { this.sun?.dispose(); this.sun = rt(e.w, e.h, { type: THREE.UnsignedByteType, ...NEAREST }); } u.tSun.value = this.sun.texture; this.sunPass.render(r, this.sun); }
    const w = Math.ceil(e.w / 8), h = Math.ceil(e.h / 8); if (this.glow?.width !== w || this.glow.height !== h) { this.glow?.dispose(); this.glow = rt(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); u.tGlow.value = this.glow.texture; } this.glowPass.render(r, this.glow);
    this.pass.render(r, t.hdr);
    const L = this.engine.lights, cam = this.engine.camera.position; let n = 0; const list = L.length > this.max ? [...L].sort((a, b) => a.pos.distanceToSquared(cam) - b.pos.distanceToSquared(cam)).slice(0, this.max) : L;
    for (const l of list) { if (!(l.intensity > 0) || l.ring) continue; const k = l.intensity * (1 + 2.6 * Math.exp(-l.intensity / 3)); /* in the dark even a weak lamp counts */ this.aPos.setXYZW(n, l.pos.x, l.pos.y, l.pos.z, l.radius); this.aCol.setXYZW(n, l.color.r * k, l.color.g * k, l.color.b * k, 0); n++; }
    this.geo.instanceCount = n; if (n) { this.aPos.needsUpdate = this.aCol.needsUpdate = true; r.setRenderTarget(t.hdr); r.render(this.scene, this.engine.camera); }
    const H = this.engine.halo; if (H && H.pos.w > .003 && Math.hypot(H.pos.x - cam.x, H.pos.y - cam.y, H.pos.z - cam.z) < 300) { const R = u.uRing.value; R[0].copy(H.pos); R[1].copy(H.axis); R[2].copy(H.head); r.setRenderTarget(t.hdr); r.render(this.ringScene, this.engine.camera); }
  }
}
