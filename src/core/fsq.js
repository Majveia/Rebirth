// Full-screen passes.
import * as THREE from 'three';
import { G, G_DECL } from './globals.js';
import { PRECISION, COMMON } from '../glsl/common.js';

const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.Camera();
const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
const mesh = new THREE.Mesh(geo); mesh.frustumCulled = false; scene.add(mesh);

const VS = /* glsl */`${PRECISION}
in vec3 position; out vec2 vUV;
void main(){ vUV = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;

/**
 * new Pass('name', { frag, uniforms, defines, blend, out })
 *   frag: GLSL containing void main(); write to `o` (vec4) unless out:false (declare your own MRT outputs)
 *   All global uniforms + COMMON are available. vUV is 0..1.
 */
export class Pass {
  constructor(name, { frag, uniforms = {}, defines = {}, blend = null, out = true, common = true }) {
    this.name = name; this.uniforms = uniforms;
    this.material = new THREE.RawShaderMaterial({
      name, glslVersion: THREE.GLSL3, defines, uniforms: { ...G, ...uniforms }, vertexShader: VS,
      fragmentShader: `${PRECISION}\nin vec2 vUV;\n${out ? 'layout(location=0) out vec4 o;\n' : ''}${G_DECL}\n${common ? COMMON : ''}\n${frag}`,
      depthTest: false, depthWrite: false, transparent: !!blend,
    });
    if (blend === 'add') Object.assign(this.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    if (blend === 'over') Object.assign(this.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }); // premultiplied
    if (blend === 'fog') Object.assign(this.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor }); // rgb + dst*a
    if (blend && blend !== 'add') Object.assign(this.material, { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); // keep reactive mask
  }
  /** render into target (null = canvas). face/mip for cube targets */
  render(renderer, target, face = 0, mip = 0) {
    mesh.material = this.material;
    renderer.setRenderTarget(target, face, mip);
    renderer.render(scene, cam);
  }
  dispose() { this.material.dispose(); }
}

export function rt(w, h, o = {}) {
  const t = new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, colorSpace: THREE.NoColorSpace,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false, ...o,
  });
  return t;
}
export const NEAREST = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
