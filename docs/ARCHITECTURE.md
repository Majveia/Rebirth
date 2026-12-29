# REBIRTH — how it is built

Read `docs/BIBLE.md` first (what it must feel like) and `docs/REALMS.md` (the places). This file is the contract: who owns what, how parts talk, how to look at your work.

WebGL2, three.js r188, no framework, ES modules, Vite. Deferred HDR renderer written for this piece. Working colour space: **linear Display-P3**.

## Rules

1. **Own your files.** Edit only files you own (table below) plus new files you create inside your area. Need a change elsewhere? Keep it out of your branch and say so in your report, with the exact patch you want.
2. **The build always runs.** Every commit must load `?realm=nox`, `lab` and `aurum` without console errors.
3. **Look at everything.** Render, open the PNG, criticise it as the harshest art director you can imagine, fix, repeat. Never report something you have not seen.
4. **No generic look.** No default bloom soup, no rainbow, no grey haze, no plastic, no visible tiling, no stretched noise, no symmetrical emptiness.
5. **Cheap on the GPU, silent on the CPU.** No per-frame allocations in hot paths, no per-frame `new`, no per-frame geometry uploads bigger than ~64 KB.
6. **Honest.** If something is faked, partial or untested, say so.

## One frame (`src/core/engine.js`)

`shadows → env (sky cube, GGX mips, SH) → gi → mirror (world reflected in water, life forced to 1) → G-buffer → linear depth → [pathtrace | ao → reflections → lighting + small lights] → sky → clouds → water → volumetric → fx scene → taa/upscale to output → lens → post`

Internal resolution = output × `engine.scale` (dynamic). TAA reconstructs output resolution, so **thin crisp detail is welcome, sub-pixel noise is not**.

G-buffer: `gA` RGBA8 √albedo + AO · `gB` RGBA16F oct normal, roughness, metal · `gC` RGBA16F emissive, param2 · `gD` RGBA16F velocity.xy, param, model.
Models (`s.model`): `M_LIT` · `M_FOLIAGE` (param = translucency) · `M_CLOTH` (param = sheen) · `M_SAND` (param = glitter) · `M_CLEARCOAT` (param = film thickness 0..1, param2 = iridescence) · `M_SSS` (param = amount) · `M_UNLIT` (emissive only). Two special ranges of `param`, for any model: between -1 and 0 that share of the small lamps passes the surface by (the dragon's belly hangs right above its own street lamps); `param - 10` marks the ink figure: it takes the light of a world, hardly its colour (`own()` in `src/passes/lighting.js`).

## Making things

```js
import { makeSurface, surfaceMesh, makeFX } from '../core/surface.js';
const surf = makeSurface({
  name: 'thing', varyings: 'vec3 vFoo; flat float vId', attributes: 'in vec4 iPos;', uniforms: { uX: { value: 1 } },
  vertex: 'P += N*sin(uTime)*.1; PP += ...same with (uTime-uDt)...;',   // P world pos, N world normal, PP world pos last frame (motion vectors!), vUV, vC
  surface: 's.albedo = vec3(.5); s.rough = .4; s.N = ...; s.emissive = ...*lifeAt(vWP);', // reads vWP vN vUV vC V
  fragmentPars: 'helpers', doubleSided: false, alphaTest: false,          // alphaTest:true if surface may discard
});
scene.add(surfaceMesh(geometry, surf, { shadow: true, mirror: true, dynamic: false, cull: true }));  // dynamic:true if its matrix moves
```
One description gives G-buffer, shadow and mirror-world materials. Instancing: `InstancedBufferGeometry` + `attributes` (never `InstancedMesh`), `cull:false` or correct bounds. Anything animated in the vertex stage must write `PP`.

Glow, particles, ribbons, beams: `makeFX({ vertex, fragment, blend:'add'|'over', varyings, attributes, uniforms })`, fragment writes premultiplied `o` (alpha also tells TAA "this moves": use .2–.6), has `softFade(metres)`; add meshes to `fx` (not `scene`).
Full-screen: `new Pass(name, { frag, uniforms, blend })`, target helper `rt(w, h, opts)`.
Small lights: push `{ pos:Vector3, color:Color, radius, intensity }` to `engine.lights` (≤256 nearest are drawn; intensity ≈ candela-ish, 1–40).

Globals (uniforms in every shader, `G.x.value` in JS, `src/core/globals.js`): `uTime uDt uFrame uCam uSunDir uSunColor uAmbient uWind(dir.xz, strength, phase) uPlayer uPlayerVel uEmber uCall uAudio(bass,mid,high,beat) uBeat uWaterY tBlue tNoise2 tNoise3 tEnv tSH …`
GLSL everywhere (`src/glsl/common.js`): hashes (PCG, never sin-hash), `vnoise gnoise gnoised gnoisedP fbm worley voroEdge`, `blue blueT vogel basis`, `lifeAt(p) frontAt(p) callAt(p)`, `terrainH terrainS terrainSun`, `kelvin thinFilm hsv pal`, `linZ worldFrom viewRay`.

**Life.** `lifeAt(p)` 0 asleep → 1 reborn, `frontAt(p)*uWaveGlow` = the travelling front. *Every* surface, creature, sound and sky must have both states and a beautiful transition. In the mirror pass life is forced to 1 by itself: the reflection remembers.

**Solid world.** `world.solids.add(mesh, { albedo, emissive, rough, metal, always }, { proxy, walk })` for every static thing. It becomes collision, camera avoidance, ray-traced bounce light and reflections. Give heavy meshes a lighter `proxy`. Registered before `build()` returns. `land.albedo`/`land.rough` = average ground colour for bounced light.
Rays: `RAY_GLSL` + `RAY_UNIFORMS` (`src/passes/rayscene.js`) give any shader `traceScene(ro, rd, tmax, out Hit)` and `traceAny(ro, rd, tmax)` over the real triangles and the land.
Moving things you can stand on: `world.movers.push({ ground(x,z,y) → {y, normal, vel} | null })`.

## Realm contract (`src/realms/<id>.js`, default export object, or function(seed) → object)

`id name title spawn yaw walkWater`
`land: { size:4096, res, spacing, glsl:'float landHeight(vec2 p){…}', detail:'float landDetail(vec2 p, vec3 n, float dist){…}', surface, surfacePars, uniforms }` — the world is a **torus**: everything periodic over `size`; use `pn pfbm pridge erode` (periodic). Helpers: `T_ LN slope dist` in `surface`.
`water: { y, amp, freq, speed, mirrorLife, deep, shallow, … }` + optional `waterGLSL` defining `vec3 waterExtra(P,N,V,dist,F)`.
`look(life) → { sunDir sunColor ambient fogColor fog:[density,falloff,baseY,max] fogSun:[r,g,b,g] mist:[density,falloff,baseY,noise] shaft:[r,g,b,maxDist] wind:[x,z,strength] ember:[r,g,b,i] grade:{exposure autoMin autoMax autoKey bloom halation contrast saturation lift gamma gain vignette grain sharpen chroma} }`
`skyGLSL` defines `vec3 skyColor(vec3 rd, float life, float detail)` (detail 0 = for light probes, 1 = visible) · `skyUniforms` · optional `clouds`.
`build({ engine, world, scene, fx, terrain, player, audio, vfx, quality }) → { update(dt,t), dispose(), groundAt? }` (may be async).
Story: set `world.story.bells = [{ pos, reach, note, wave:{max,speed}, onRing() }]` (3–5) and `world.story.eye = { pos, radius, to }`.
Events: `world.on('bell'|'silence'|'climax'|'reborn'|'eye'|'dive'|'call'|'wave'|'waveEnd'|'realm', fn)`.

## Ownership

| Area | Files |
|---|---|
| lead | `src/main.js src/core/{engine,globals,fsq,surface}.js src/glsl/common.js src/world/{world,solids,terrain,journey}.js tools/ docs/ index.html vite.config.js package.json` |
| light | `src/passes/{gi,ao,lighting,env,shadows}.js` |
| rays | `src/passes/{rayscene,reflections,pathtrace}.js` |
| picture | `src/passes/{taa,lens,post}.js src/core/quality.js` |
| sky | `src/glsl/sky.js src/passes/{clouds,volumetric,background}.js` |
| water | `src/passes/{water,mirror}.js src/world/ripples.js` |
| matter | `src/glsl/materials.js src/core/matlib.js` |
| pilgrim | `src/player/{pilgrim,body,cloak,ribbons,anim}.js` |
| motion | `src/player/{player,camera}.js src/input/* src/ui/*` |
| sound | `src/audio/* public/audio/*` |
| vfx | `src/fx/*` |
| flora | `src/life/{scatter,grass,flora,trees}.js` |
| fauna | `src/life/{fauna,flock,whale,…}.js` |
| kit | `src/kit/* tools/sculpt/* public/mesh/*` |
| cinema | `src/cine/* src/world/story.js public/voice/*` |
| realms | one file (or folder `src/realms/<id>/`) per realm |

Each area may add a stage `src/realms/lab-<area>.js` to look at its work in isolation.

## Budgets (reference: laptop RTX 4060 / M3 Pro, 2560×1440 out, internal ≈1080p, 60 fps)

shadows 2.0 · gi 1.5 · mirror 1.2 · gbuffer 2.5 · ao .8 · reflections 1.0 · lighting 1.5 · sky .5 · clouds 1.2 · water .6 · volumetric .6 · fx .8 · taa .5 · lens .4 · post .6 ms. CPU ≤ 4 ms. ≤ 250 draw calls and ≤ 2.5 M triangles per G-buffer. GPU memory ≤ 600 MB high, ≤ 220 MB low. Shipped files: ≤ 40 MB total, ≤ 150 files.
There is no GPU in this container. `--prof` gives software-GL milliseconds: use them to compare before/after (≤ +15% for the same picture), not as truth. Rule of thumb at 720×405 internal: 100 ms here ≈ 1–2 ms on the reference at 1080p for arithmetic, ≈ 0.4 ms for texture-heavy work.
Everything must scale through `engine.quality` (`low` = phones: no GI, no reflections pass, few steps) and look good there too.

## Portability

WebGL2 on ANGLE/D3D11, Metal, Mali, Adreno, iOS. ≤16 samplers per shader (count the shared ones you actually use). `textureLod`/`texelFetch` inside loops and branches. No linear filtering of 32F textures (use half float). highp everywhere. No `sin` hashes. No feedback loops. No unbounded loops. Avoid giant shaders with nested loops that unroll (D3D compile time): keep loop counts constant and modest. Integer varyings `flat`.

## Looking at your work

First time in a worktree: `ln -s /home/user/Rebirth/node_modules node_modules`

```
node tools/shot.mjs --realm lab --view "0,3,11,0,1,-2,50" --frames 12 --out shots/a.png        # fixed camera: pos, target, fov
node tools/shot.mjs --realm aurum --play --keys "KeyW:0-3,Space:1-1.3" --time 2.5 --out shots/b.png  # playing, third person
   --life 0..1   --eval "js"  --after "js"  --seq 6 --every .3 (motion: b_0…b_5.png)  --q low|medium|high|ultra  --w 1920 --h 1080  --prof  --track t.json
node tools/shot.mjs --realm nox --frames 10 --out shots/s.png --views "wide|0,3,12,0,2,0,50|0| ;; alive|0,3,12,0,2,0,50|1| ;; later|||await RB.run(120,1/60,false)"
   # ↑ many pictures from ONE page load, plus one labelled contact sheet (shots/s.png). name|camera|life|js, any field may be empty. Use this by default.
node tools/ab.mjs before.png after.png --out shots/ab.png     # blind side-by-side for a judge
```
Software GL, 4 shared cores, a lock lets 3 renders run at once. 960×540 at 10–14 frames is the working size (~10 s); 1920×1080 only for final checks. Never run more than one yourself at a time in parallel, always pass a `timeout`, never leave processes running, never kill processes you did not start.
`window.RB` in the page has everything: `RB.view RB.life RB.keys RB.run RB.world RB.player RB.engine RB.G RB.enter(id)`.

## Judging

Would this hold up as a full-screen 4K still on a QD-OLED next to the best shipped games? Look for: true blacks and precious highlights; shape and silhouette at thumbnail size; material you can name by eye; light that explains itself (direction, bounce, occlusion, contact); three depths; human scale against colossal scale; motion that curves and settles; no aliasing, tiling, banding, popping, swimming, blotches, plastic, floating objects. If you would not sign it, it is not done.
