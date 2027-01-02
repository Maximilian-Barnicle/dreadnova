# Dreadnova

A single-player open-world shooter for phone and PC browsers. Third person is parkour with two weak plasma blasters, first person is slower and hits hard.

![Colossus Nine, the first boss](docs/colossus-nine.jpg)

## Run it

```
npm install
npm run dev        # play while developing
npm run build      # finished game in dist/
npm test           # automatic tests of movement and boss fights
                   # Windows program: npm run build, then in desktop/: npm install, npm start (try it) or npm run exe (one file)
```

To change a voice line, edit `src/lines.json` and run `tools/voice/build_voices.py` with the name of the line. How to get the voice model stands at the top of that file. `node tests/voice.mjs` checks the voices in the running game.

Add `?webgl` to the address to use WebGL 2 instead of WebGPU.


## Under water
Crouch or dive takes you under. You swim where you look, jump rises, crouch sinks, roll is a jet burst, and shooting up through the surface makes you leap. One breath lasts three minutes and grows with every beaten guardian; rising bubbles and the surface fill it up. In the lake north of the ruins stands a drowned temple.

## The first fight

Colossus Nine never relies on one big hit. He sends 96 missiles that each think for themselves, a ring of scrap, burning saw wheels, a bloom of plasma and a net of light. Every attack has several answers:

| Answer | How |
|---|---|
| Nuvok shield | Hold `Q` (right mouse or left trigger in third person, the Nuvok button on touch). What sticks in it flies back when you let go |
| Throw back | Raise the shield at the last moment |
| Perfect dodge | Roll or dash when the missiles are close |
| White bar | Empty it and he falls, then his core lies open |

His final blow, The Eight Before Me, kills at once unless you stand in the light of Number Four, shoot out the three golden suns, or throw it back.

## Where things are

| Folder | What it holds |
|---|---|
| `src/sim` | Rules, movement, physics, bosses. Runs without graphics |
| `src/render` | Everything you see |
| `src/options.ts`, `src/menu` | Every setting in one table (a new option is one entry), and the menu that is made from it |
| `src/render/post` | How the finished picture is made: soft shade, light shafts, glow, blur, smooth edges, sharpening, all from the settings |
| `src/speedtest.ts`, `src/melt.ts` | The speed test (a camera flight of one minute), and the way back from "Melt my PC" |
| `src/extras` | Arrows for sounds, vibration, tilting, the numbers in the corner, moving the touch buttons |
| `src/music.ts`, `src/audio.ts` | Music and sounds, made in the browser |
| `src/score.ts` | The music between the fights: which piece belongs to which place, and when nature has the word. `tools/sound/build_music_islands.py` plays the pieces |
| `src/lines.json`, `src/voice.ts` | What the characters say in English and German, and when |
| `tools/voice` | Scripts that speak the lines and make Nuvok's sounds |
| `src/map` | The small round map in the corner (`mini.ts`; click or tap it, `M`, View button) and the large one behind it (`map.ts`; the land in `plate.ts`, all signs in `signs.ts`, both only drawn when something has changed): teleport to checkpoints, own marks (`pins.ts`), a way to follow (`way.ts`), and the compass. Names of regions and checkpoints go into `names.ts`: a new checkpoint needs a line there. Tests: `node tests/minimap.mjs`, `node tests/worldmap.mjs` |
| `src/sim/camps.ts`, `src/render/camp.ts` | Base camps out of one kit: `placeCamp` before the world is made, `buildCamp` for the looks. `?camp=1..3` shows one 50 m from the start. `tools/blender/build_camp.py` sculpts the parts, `tools/sound/build_camp.py` makes the sounds |
| `src/sim/wildlife.ts`, `src/render/wildlife.ts` | The peaceful animals: how they live and get scared, and how they look. `tools/blender/build_wildlife.py` sculpts them |
| `src/sim/regions.ts`, `src/sim/wilds.ts` | Who lives where, and who turns up when: every kind has regions, nobody has a fixed place, and nobody appears near the hero or in his sight |
| `src/sim/beasts.ts`, `src/sim/hunters.ts` | The wild ones themselves. Goat, hare, crab, strider, tortoise and jelly mind their own business; hound, maw, sand diver, wasp, eel and boar fight (and the stalker in `foes.ts`) |
| `src/render/creatures.ts`, `src/render/rigs.ts` | How they look and move: one material for all, bones worked out here. `tools/blender/build_creatures.py` sculpts them, `look_creatures.py` takes pictures in Blender, `tools/sound/build_creatures.py` makes their voices |
| `src/sim/growth.ts`, `src/render/wild.ts` | Everything small that grows and lies around: 40 plants and things, what suits which ground (`RULES`), and how they are drawn: all shapes cut into bundles of 32 triangles, one single call, for every thing only as much detail as its size on the screen asks for. `tools/blender/build_wild.py` makes the shapes in four steps of detail |
| `src/render/bounce.ts` | Light that bounces: a coarse map around him in which hills, trees and lava give their light to each other, a little in every picture |
| `src/sim/echo.ts` | Sound that follows the shapes: rays find the echo of a place, answers of far walls, and the way around a rock for what stands behind it |
| `src/render/pieces.ts` | Big shapes cut into squares of the map, so that only what is in the picture is drawn |
| `tools/blender` | Scripts that build the 3D models |
| `src/app.ts`, `src/stay.ts`, `public/sw.js` | Dreadnova like an app: home screen, new versions, playing without internet |
| `desktop/` | The Windows program (Electron): one file, no internet. `.github/workflows/windows.yml` builds it, starts it on Windows and keeps it as a download |
| `tools/icon` | Draws the icons from a formula |
| `tests` | Automatic tests and screenshot tools |

Sources of the free assets are in [CREDITS.md](CREDITS.md).
