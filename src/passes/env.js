// Sky → cube map (sharp + mips) → GGX-prefiltered cube (tEnv) → 9 SH coefficients (tSH).
// Everything ambient in the universe is lit by this: diffuse sky light, rough reflections, fog colour.
import * as THREE from 'three';
import { Pass, rt, NEAREST } from '../core/fsq.js';
import { G } from '../core/globals.js';

const FACE = /* glsl */`
uniform float uFace;
vec3 faceDir(vec2 uv){ vec2 p = uv*2.-1.; int f = int(uFace+.5);
  if (f==0) return normalize(vec3(1.,-p.y,-p.x)); if (f==1) return normalize(vec3(-1.,-p.y,p.x));
  if (f==2) return normalize(vec3(p.x,1.,p.y));  if (f==3) return normalize(vec3(p.x,-1.,-p.y));
  if (f==4) return normalize(vec3(p.x,-p.y,1.)); return normalize(vec3(-p.x,-p.y,-1.)); }`;

export class EnvPass {
  constructor(engine, size = 128) {
    this.engine = engine; this.size = size; this.mips = Math.log2(size) - 1 | 0; // down to 4px
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.NoColorSpace };
    this.raw = new THREE.WebGLCubeRenderTarget(size, { ...o, generateMipmaps: true });
    this.pre = new THREE.WebGLCubeRenderTarget(size, { ...o, generateMipmaps: false });
    this.pre.texture.mipmaps = Array.from({ length: this.mips }, () => ({}));
    this.sh = rt(9, 1, { type: THREE.FloatType, ...NEAREST });
    this.uFace = { value: 0 }; this.uRough = { value: 0 }; this.face = 0; this.sky = null; this.dirty = true;
    this.filter = new Pass('env-prefilter', { uniforms: { uFace: this.uFace, uRough: this.uRough, tRaw: { value: this.raw.texture }, uSize: { value: size } }, frag: /* glsl */`
      uniform samplerCube tRaw; uniform float uRough, uSize; ${FACE}
      float D(float nh, float a){ float a2=a*a, d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
      float vdc(uint b){ b=(b<<16u)|(b>>16u); b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u); b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return float(b)*2.3283064365386963e-10; }
      void main(){ vec3 N = faceDir(vUV); if (uRough < .01){ o = vec4(min(textureLod(tRaw, N, 0.).rgb, vec3(60.)), 1.); return; }
        float a = uRough*uRough; mat3 B = basis(N); vec3 s = vec3(0); float w = 0.; const int n = 32;
        for (int i=0;i<n;i++){ vec2 u = vec2((float(i)+.5)/float(n), vdc(uint(i))); float ct = sqrt((1.-u.x)/(1.+(a*a-1.)*u.x)), st = sqrt(1.-ct*ct); vec3 H = B*vec3(st*cos(TAU*u.y), st*sin(TAU*u.y), ct); vec3 L = reflect(-N, H); float nl = dot(N, L);
          if (nl > 0.){ float nh = max(dot(N,H), 0.); float pdf = D(nh, a)*.25+1e-4; float lod = .5*log2(6.*uSize*uSize/(4.*PI)*1./(float(n)*pdf))*1. ; lod = max(0., .5*log2((1./(float(n)*pdf))/(4.*PI/(6.*uSize*uSize)))+1.); s += min(textureLod(tRaw, L, lod).rgb, vec3(40.))*nl; w += nl; } }
        o = vec4(s/max(w,1e-3), 1.); }` });
    this.shp = new Pass('env-sh', { uniforms: { tRaw: { value: this.raw.texture } }, frag: /* glsl */`
      uniform samplerCube tRaw; uniform float uFace; 
      vec3 fd(int f, vec2 p){ if (f==0) return vec3(1.,-p.y,-p.x); if (f==1) return vec3(-1.,-p.y,p.x); if (f==2) return vec3(p.x,1.,p.y); if (f==3) return vec3(p.x,-1.,-p.y); if (f==4) return vec3(p.x,-p.y,1.); return vec3(-p.x,-p.y,-1.); }
      void main(){ int k = int(gl_FragCoord.x); vec3 s = vec3(0); float W = 0.; const int n = 8;
        for (int f=0;f<6;f++) for (int y=0;y<n;y++) for (int x=0;x<n;x++){ vec2 p = (vec2(x,y)+.5)/float(n)*2.-1.; vec3 q = fd(f,p); float r2 = dot(q,q); float w = 1./(r2*sqrt(r2)); vec3 d = q*inversesqrt(r2);
          float b = k==0 ? .282095 : k==1 ? .488603*d.y : k==2 ? .488603*d.z : k==3 ? .488603*d.x : k==4 ? 1.092548*d.x*d.y : k==5 ? 1.092548*d.y*d.z : k==6 ? .315392*(3.*d.z*d.z-1.) : k==7 ? 1.092548*d.x*d.z : .546274*(d.x*d.x-d.y*d.y);
          s += min(textureLod(tRaw, d, 4.).rgb, vec3(30.))*b*w; W += w; }
        o = vec4(s*4.*PI/W/PI*PI, 1.); }` }); // integral over the sphere; shIrr() divides by PI via its band factors
    G.tEnv.value = this.pre.texture; G.tSH.value = this.sh.texture;
  }
  setRealm(realm) {
    this.sky?.dispose();
    this.sky = new Pass('env-sky', { uniforms: { uFace: this.uFace, ...(realm.skyUniforms || {}) }, frag: `${FACE}\n${realm.skyGLSL}\nvoid main(){ vec3 d = faceDir(vUV); o = vec4(min(skyColor(d, max(uLifeSky, uLifeOverride), 0.), vec3(200.)), 1.); }` });
    this.dirty = true;
  }
  _raw(f) { this.uFace.value = f; this.raw.viewport.set(0, 0, this.size, this.size); this.sky.render(this.engine.renderer, this.raw, f); }
  _pre(f) { const r = this.engine.renderer; this.uFace.value = f; for (let m = 0; m < this.mips; m++) { const s = this.size >> m; this.pre.viewport.set(0, 0, s, s); this.uRough.value = m / 5; this.filter.render(r, this.pre, f, m); } }
  render() {
    if (!this.sky) return;
    if (this.dirty) { for (let f = 0; f < 6; f++) this._raw(f); for (let f = 0; f < 6; f++) this._pre(f); this.shp.render(this.engine.renderer, this.sh); this.dirty = false; return; }
    const f = this.face = (this.face + 1) % 6; this._raw(f); this._pre(f); this.shp.render(this.engine.renderer, this.sh);
  }
}
