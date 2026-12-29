// Shared noise textures: blue noise (64², 4 layers, void-and-cluster), tiling 2D RGBA noise, 3D cloud noise.
import * as THREE from 'three';
import { G } from './globals.js';
import { BLUE64 } from './blue64.js';
import { Pass, rt } from './fsq.js';
export function initNoise(renderer) {
  const raw = Uint8Array.from(atob(BLUE64), c => c.charCodeAt(0)); const b = new THREE.DataTexture(raw, 64, 64, THREE.RGBAFormat, THREE.UnsignedByteType);
  b.minFilter = b.magFilter = THREE.NearestFilter; b.wrapS = b.wrapT = THREE.RepeatWrapping; b.needsUpdate = true; G.tBlue.value = b;
  // tiling 2D: r perlin fbm, g worley F1, b value fbm hi-freq, a voronoi edge
  const n2 = rt(512, 512, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  const p2 = new Pass('noise2', { frag: /* glsl */`
    float fb(vec2 p, float per){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*gnoisedP(p,per).x; p*=2.; per*=2.; a*=.5; } return s; }
    vec2 wP(vec2 x, float per){ vec2 n=floor(x), f=x-n; float a=8., b=8.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j); vec2 r=g+hash22(mod(n+g,per))-f; float d=dot(r,r); if(d<a){b=a;a=d;} else if(d<b) b=d; } return sqrt(vec2(a,b)); }
    void main(){ vec2 w = wP(vUV*16., 16.); o = vec4(fb(vUV*8.,8.)*.9+.5, w.x, fb(vUV*32.+5.,32.)*.9+.5, saturate((w.y-w.x)*1.6)); }` });
  p2.render(renderer, n2); G.tNoise2.value = n2.texture; p2.dispose();
  // 3D 64³: r perlin-worley, g worley mid, b worley fine, a perlin. drawn slice by slice into an atlas, read back once
  const S = 64, atlas = rt(S * 8, S * 8, { type: THREE.UnsignedByteType }); const p3 = new Pass('noise3', { frag: /* glsl */`
    float gn(vec3 x, float per){ vec3 i=floor(x), f=x-i; vec3 u=f*f*f*(f*(f*6.-15.)+10.); float r[8]; for(int k=0;k<8;k++){ vec3 o3=vec3(k&1,(k>>1)&1,k>>2); r[k]=dot(hash33(mod(i+o3,per))*2.-1., f-o3); } return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z); }
    float wo(vec3 x, float per){ vec3 n=floor(x), f=x-n; float a=8.; for(int k=-1;k<=1;k++) for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec3 g=vec3(i,j,k); vec3 r=g+hash33(mod(n+g,per))-f; a=min(a,dot(r,r)); } return 1.-saturate(sqrt(a)); }
    void main(){ ivec2 px=ivec2(gl_FragCoord.xy); ivec2 t=px/64; vec3 p=(vec3(px-t*64, t.x+t.y*8)+.5)/64.; float pe=0., a=.6, f=4.; for(int i=0;i<4;i++){ pe+=a*gn(p*f,f); f*=2.; a*=.5; } pe=saturate(pe*.8+.5);
      float w1=wo(p*4.,4.)*.625+wo(p*8.,8.)*.25+wo(p*16.,16.)*.125, w2=wo(p*8.,8.)*.625+wo(p*16.,16.)*.25+wo(p*32.,32.)*.125, w3=wo(p*16.,16.)*.7+wo(p*32.,32.)*.3; o=vec4(saturate(remap(pe, 0., 1., w1*.75, 1.)), w2, w3, pe); }` });
  p3.render(renderer, atlas); const buf = new Uint8Array(S * 8 * S * 8 * 4); renderer.readRenderTargetPixels(atlas, 0, 0, S * 8, S * 8, buf); const vol = new Uint8Array(S * S * S * 4);
  for (let z = 0; z < S; z++) { const ox = (z % 8) * S, oy = (z / 8 | 0) * S; for (let y = 0; y < S; y++) { const s = ((oy + y) * S * 8 + ox) * 4; vol.set(buf.subarray(s, s + S * 4), (z * S * S + y * S) * 4); } }
  const t3 = new THREE.Data3DTexture(vol, S, S, S); t3.format = THREE.RGBAFormat; t3.type = THREE.UnsignedByteType; t3.wrapS = t3.wrapT = t3.wrapR = THREE.RepeatWrapping; t3.minFilter = THREE.LinearMipmapLinearFilter; t3.magFilter = THREE.LinearFilter; t3.generateMipmaps = true; t3.unpackAlignment = 1; t3.needsUpdate = true; G.tNoise3.value = t3; atlas.dispose(); p3.dispose();
}
