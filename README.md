# REBIRTH

A playable, real-time universe in three.js, told as a film you can walk through.

![The Pilgrim and the dragon of Vesper look at each other](docs/pictures/vesper.jpg)

> Once, there was a last star. It ended the way a song ends… They say the dark after it was complete. They are wrong. Look down.

You are the Pilgrim: a figure of ink and porcelain that seems to have stepped out of a drawing, solid black, bare white, one red sash, a face mended with one line of gold, a raven, a sword that is drawn rather than forged, and behind the head, always, a disc of pale gold like the sun of an icon. When you sing it bursts, and the lining of the robe opens to the stars. You stand on a black mirror sea. The sky above is dead. Its reflection still blazes. Six worlds are asleep: surf, leap, fly and sing through them, ring their bells, and each one wakes in a wave of light that crosses the land. Then its Eye opens and you dive into the next. Behind the last world lie the Dreams, which never end: every number is another land.

**It is a work in progress.** What is missing or untested is listed honestly [below](#what-to-know).

| | |
|---|---|
| ![Nox: the sky is dead, its reflection burns](docs/pictures/nox.jpg) | ![Aurum, after the desert has flowered](docs/pictures/desert.jpg) |
| ![Sylva: a forest grown as a cathedral](docs/pictures/sylva.jpg) | ![Vesper: the dragon comes through the gate](docs/pictures/gate.jpg) |

Every picture here is a screenshot of the running game.

## Run it

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # a static site in dist/, about 12 MB
```

It needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). It looks best on a wide-gamut screen in a dark room, and headphones are worth it. There are no accounts, no tracking and no network requests except for its own files.

## How to move

| | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Walk, run | `W A S D` or arrows | drag on the left half | left stick |
| Look | mouse | drag on the right half | right stick |
| Surf | hold `Shift` or the right button | push past the ring, or flick up | right trigger |
| Leap, and beat your wings in the air | `Space` | tap anywhere | `A` |
| Glide | hold `Space` in the air | hold still in the air, then steer with that thumb | hold `A` |
| Dive | hold `C` | flick down | left trigger |
| Sing | `E`, `F` or left click | tap with two fingers | `X` or `Y` |
| Distance | wheel | | d-pad up, down |
| Menu, photograph | `Esc`, `P` | small mark in the corner | `Start`, `Back` |
| Star chart, hide everything | `M`, `H` | in the menu | in the menu |

There is nothing to lose and no one to fight. Long falls end softly, and the wind, the light and the lines in the land show the way.

## The worlds

| | | |
|---|---|---|
| **NOX** | *The Sea of Glass* | The sky is dead but its reflection lives. A sleeping face, a drowned choir, a ring a kilometre wide |
| **AURUM** | *Dunes of the Buried Kings* | Seven-hundred-metre descents of singing sand, kings buried to the chest, a hall of hands. When it wakes, the desert flowers |
| **SYLVA** | *The First Cathedral* | A forest grown as a gothic nave, with leaves for stained glass |
| **CAELUM** | *The Upward Sea* | No ground. An ocean of cloud, waterfalls that fall up, a stair around a storm |
| **VESPER** | *The City That Prayed* | A rain-black temple megacity. The cathedral is the club |
| **OMEGA** | *The Door* | A road of light around a black hole that really bends light, and a cathedral that builds itself over you |
| **The Dreams** | *numbered, without end* | Meadows that breathe, coasts that are organs, and a whale made of night sky you can ride |

## Sing, and something answers

Every world hides a creature as large as the place it lives in. It wakes with the last bell, and each has a film of its own for that moment. Afterwards it is simply there: call it, and it comes.

- **Nox**: a whale under the glass, who may leap.
- **Aurum**: sand mantas that surface from the dunes like winged suns and take you along.
- **Sylva**: a stag of light as tall as the nave, with a chapel of antlers on its brow.
- **Caelum**: a pod of pearl whales with gardens on their backs.
- **Vesper**: a processional dragon, two hundred metres of black lacquer, gold leaf and neon, that everybody took for a broken sign around the rose window. When it wakes it drinks the light of the whole city, holds its breath, and gives everything back with its voice. Then it comes to you, and in the black of its eye you see yourself: not a painted figure but you, as you stand there at that moment. Surf down the avenue and it races you, drums and firecrackers and all.

![The Pilgrim in the dragon's pupil](docs/pictures/eye.jpg)

## How it is made

Nearly everything you see is computed: the game uses no image textures, no photographs and no stock models. Terrain, stone, trees, cloth, clouds, skies, creatures and the music are code; the hero's body and a few statues are sculpted by scripts in `tools/sculpt` and baked into small mesh files.

- **Picture.** A deferred HDR renderer on WebGL 2 with a linear Display-P3 working space and jittered low-resolution rendering, reconstructed to full resolution over time. Film-like exposure, bloom, halation, lens, grading and grain.
- **Light.** Physically based materials (cloth, sand, clear coat, thin film, skin-like scattering), four blended shadow cascades with soft penumbrae and contact shadows, ambient occlusion with bent normals, up to 256 local lights, sky light from a live prefiltered probe, and bounced light from ray-traced irradiance probes over a software BVH.
- **Air.** A physical atmosphere per world (Rayleigh, Mie, ozone, aerial perspective), volumetric clouds with their own shadows, froxel-style shafts, height mist, rain, spray, embers.
- **Water.** A true planar mirror that can remember another sky than the one above it, ripples that answer your feet, shorelines, foam and caustics.
- **Land.** Streaming clipmap terrain with eroded heightfields on 2 to 4 km tori, walked on with the same function that draws it.
- **Life.** One field, `lifeAt(x, z)`, says how awake each point of a world is. Colour, wind, leaves, light, sound and score all read it, so the wave of rebirth is one event everywhere at once.
- **Hero.** A procedural animation system: gait, foot and hand IK, balance, momentum, simulated gown, sleeves and hair, a drawn sun that lights what it touches, and a body that breaks and mends.
- **Sound.** An adaptive score composed and synthesised live in the browser from the state of the world, spatial effects, convolution spaces, footsteps by material, and a narrated prologue and finale.
- **Speed.** A governor measures real frame times and moves between four tiers, from phones to large desktop cards.

[`docs/BIBLE.md`](docs/BIBLE.md) holds the story and the look, [`docs/REALMS.md`](docs/REALMS.md) the level design, and [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) the renderer and its contracts.

```
src/core      renderer, frame graph, uniforms, surfaces, quality governor
src/passes    shadows, light, probes, water, clouds, volumetrics, anti-aliasing, picture
src/glsl      shared shader library: noise, sky, atmosphere, water, light
src/world     terrain, solids, bells and waves, the journey, the dreams
src/realms    the worlds, one file each, with their parts beside them
src/player    the Pilgrim: movement, skeleton, cloak, ribbons, halo, camera
src/cine      prologue, title, the Eye, the dive, finale
src/audio     synthesiser, score, spaces, foley
tools         screenshots, playthroughs, blind A/B sheets, sculpting, audio analysis
```

`node tools/shot.mjs --realm nox --views "name|px,py,pz,tx,ty,tz,fov|life" --out shots/x.png` renders deterministic pictures in a headless browser, and `node tools/playtest.mjs --dist` plays the built game.

## What to know

- **It has never been run on a graphics card by its author.** Everything so far was built and tested on a software rasteriser, in Chromium. Frame rates on real hardware, other browsers and real phones are unknown; the governor is there to adapt, but has not been proven.
- "Ray traced" here means software: a BVH walked by the CPU for probes, and rays marched in shaders. WebGL has no hardware ray tracing, mesh shaders or vendor upscalers.
- Extended HDR output is an opt-in experiment and untested on a real HDR display.

## Credits

Built on [three.js](https://threejs.org) and [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) (MIT). Type: Cormorant Garamond (SIL Open Font License). The narrator's lines were generated with [ElevenLabs](https://elevenlabs.io). Full notices are in [`public/licenses.txt`](public/licenses.txt).
