# Asset sources

Everything below is CC0 1.0 (public domain), except the recorded human movements, which are free to use with the note under the table, the letters (SIL Open Font License 1.1), the voices and the libraries. Files were read through public GitHub mirrors; the original source is listed.

| Used for | Asset | Original source | Read from |
|---|---|---|---|
| Hero body, face, hair | Universal Base Characters (Standard) | Quaternius, quaternius.com | github.com/NafisRayan/Animate-Rigged-Humanoid-No-Blender |
| Hero animations | Universal Animation Library 1 and 2 (Standard) | Quaternius, quaternius.com | same |
| Hero animations: walking, jogging, falls, rolls, gestures | Recorded human movements, cut and fitted to the hero with tools/anim/retarget.py | Carnegie Mellon University Graphics Lab Motion Capture Database, mocap.cs.cmu.edu | github.com/una-dinosauria/cmu-mocap |
| Cliff texture | Rock051 | ambientCG, ambientcg.com | github.com/zuujis-cc0/ambientcg-materials-rock-3 |
| Meadow texture | Grass004 | ambientCG | github.com/zuujis-cc0/ambientcg-materials-grass |
| Shore texture | Ganges River Pebbles | Poly Haven, polyhaven.com | github.com/zuujis-cc0/polyhaven-textures-ground-and-terrain-2 |
| Barrels, planks | Brown Planks 09 | Poly Haven | github.com/zuujis-cc0/polyhaven-textures-wood |
| Rocks | Boulder 01, Coast Rocks 05, Coastal Cliff 02 | Poly Haven | github.com/zuujis-cc0/polyhaven-models-nature |
| Fir branches | Fir Sapling Medium | Poly Haven | same |
| Purple and broad island trees | Jacaranda Tree, Island Tree 02 | Poly Haven | api.polyhaven.com |
| Sky | Kloofendal 48d Partly Cloudy (Pure Sky), 4k | Poly Haven | api.polyhaven.com |
| Factory yard | Modular Factory Facade, Overhead Crane, Modular Industrial Pipes 01, Barrel 01, Barrel 02, Concrete Road Barrier 02, Old Tyre, Old Military Compressor | Poly Haven | api.polyhaven.com |
| Yard floor, rubble, steel | Concrete Floor Damaged 01, Cracked Concrete 02, Concrete Debris, Rusty Metal 04 | Poly Haven | api.polyhaven.com |
| Letters: titles and buttons | Big Shoulders | The Big Shoulders Project Authors, 2019 | npm @fontsource/big-shoulders, licence in assets/fonts |
| Letters: texts | Barlow | The Barlow Project Authors, 2017 | npm @fontsource/barlow, licence in assets/fonts |
| Letters: what Nuvok says | Fredoka | The Fredoka Project Authors, 2016 | npm @fontsource/fredoka, licence in assets/fonts |

The title picture and the icon are pictures of the running game (tools/title.py).

The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

Made for this game: jumps, flips, climbing, gliding and many other key poses of the hero, hero clothing and gear, the plasma blasters Twin Novas and everything they shoot, wooden barrels, crashed pod, palms, flowers and grass, Colossus Nine and his armour texture, missiles, saw wheels and ghosts, Nuvok, terrain, water, broken concrete, chimneys, all fire and smoke (own gas simulation), all music.
Libraries: three.js (MIT), Rapier (Apache-2.0).

## Voices

**All spoken voices in this game are made with AI. Nobody was recorded and no real person is imitated.**

| Used for | Tool | Licence |
|---|---|---|
| Colossus Nine, Undertow, Number Four, the other seven of the Eight, the lost human, in English and German | [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone Inc., every character is a mix of its preset voices, then changed with own effects. Read from the npm packages @3sln/donki-lle-voice-multi, -multi-2 and -multi-3 (0.1.1), a copy in the sherpa-onnx form | Model: BigScience Open RAIL-M (free, also for published games, as long as it is said that the voices are machine made). Code: MIT |
| Running the model | sherpa-onnx | Apache-2.0 |
| Nuvok's sounds | calculated by `tools/voice/build_nuvok.py`, no recording and no AI voice | made for this game |
| The voices of the animals and enemies | calculated by `tools/sound/build_creatures.py`, no recording | made for this game |
| Ferns, bushes, flowers, mushrooms, logs, stones, ice, shells, bones, dead trees | modelled in Blender by `tools/blender/build_wild.py`, nothing taken over | made for this game |
| Checking every line (not part of the game) | Whisper base by OpenAI | MIT |

The lines stand in `src/lines.json`. `tools/voice/build_voices.py` speaks them again after a change.

## Sounds and music

Mixed for this game from CC0 recordings with tools/sound. Orchestra and percussion: Versilian Studios (VSCO 2 Community Edition, VCSL). The music of the islands (tools/sound/build_music_islands.py) uses only these two libraries. Effects: packs published as CC0 on opengameart.org and by Kenney (kenney.nl).

| Source folder (github.com/zuujis-cc0 or github.com/sgossner) | Files used |
|---|---|
| opengameart-kenney-sound-effect/50-rpg-sound-effects | 4 |
| opengameart-kenney-sound-effect/sci-fi-sounds | 15 |
| opengameart-sound-effect-10/40-cc0-water-splash-slime-sfx | 20 |
| opengameart-sound-effect-10/50-cc0-sci-fi-sfx | 2 |
| opengameart-sound-effect-10/50-free-scifi-soundfx-192khz-64-bit-24576kbps-wav | 12 |
| opengameart-sound-effect-10/75-cc0-breaking-falling-hit-sfx | 31 |
| opengameart-sound-effect-10/gunshots | 3 |
| opengameart-sound-effect-10/machine-shutting-down | 1 |
| opengameart-sound-effect-10/robotic-transformations | 1 |
| opengameart-sound-effect-10/ufo-beam | 1 |
| opengameart-sound-effect-10/wind-whoosh-loop | 1 |
| opengameart-sound-effect-11/33-metal-clang-sounds-cast-iron-pans | 13 |
| opengameart-sound-effect-11/beach-ocean-waves | 4 |
| opengameart-sound-effect-11/chunky-explosion | 1 |
| opengameart-sound-effect-11/different-steps-on-wood-stone-leaves-gravel-and-mud | 4 |
| opengameart-sound-effect-11/explosion-somewhere-far | 1 |
| opengameart-sound-effect-11/fantozzis-footsteps-grasssand-stone | 11 |
| opengameart-sound-effect-11/footsteps-leather-cloth-armor | 7 |
| opengameart-sound-effect-11/forest-bird-sounds | 6 |
| opengameart-sound-effect-11/impact | 4 |
| opengameart-sound-effect-11/mech-stomp-step-sound | 1 |
| opengameart-sound-effect-11/metal-clang-explosions-zing | 1 |
| opengameart-sound-effect-11/metal-interactions | 3 |
| opengameart-sound-effect-11/muffled-distant-explosion | 1 |
| opengameart-sound-effect-12/42-snow-and-gravel-footsteps | 5 |
| opengameart-sound-effect-12/5-break-crunch-impacts | 4 |
| opengameart-sound-effect-12/6-short-water-splashes | 3 |
| opengameart-sound-effect-12/defect-motor-loop | 1 |
| opengameart-sound-effect-12/rocket-launch | 1 |
| opengameart-sound-effect-12/sci-fi-rts-war-unit-sounds | 1 |
| opengameart-sound-effect-12/space-laser | 1 |
| opengameart-sound-effect-12/swish-bamboo-stick-weapon-swhoshes | 14 |
| opengameart-sound-effect-12/swishes-sound-pack | 8 |
| opengameart-sound-effect-12/warp-engine-engage-sound | 1 |
| opengameart-sound-effect-12/water-waves | 2 |
| opengameart-sound-effect-12/wind1 | 2 |
| opengameart-sound-effect-8/electricity-game-sound-pack | 8 |
| opengameart-sound-effect-8/laser-beam | 1 |
| opengameart-sound-effect-8/mechanical-explosion | 1 |
| opengameart-sound-effect-8/metal-footsteps-on-concrete | 4 |
| opengameart-sound-effect-8/park-ambiences | 2 |
| opengameart-sound-effect-8/steamboat-engine-sound | 1 |
| opengameart-sound-effect-9/25-cc0-bang-firework-sfx | 17 |
| opengameart-sound-effect-9/27-metal-audio-samples-sfx | 15 |
| opengameart-sound-effect-9/amb-morning-sounds-perfect-loop | 1 |
| opengameart-sound-effect-9/cannon-fire | 1 |
| opengameart-sound-effect-9/cannon-hit | 1 |
| opengameart-sound-effect-9/cannon-hit-cannon | 1 |
| opengameart-sound-effect-9/cannon-hit-wall | 1 |
| opengameart-sound-effect-9/cc0-deep-monster-roar | 1 |
| opengameart-sound-effect-10/80-cc0-creature-sfx | 5 |
| opengameart-sound-effect-9/waterflow-sound | 1 |
| opengameart-sound-effect-9/doomsday-laser-cannon-sound-effect | 1 |
| opengameart-sound-effect-9/electricity-sound-effects-0 | 1 |
| opengameart-sound-effect-9/explosions-4 | 1 |
| opengameart-sound-effect-9/footsteps-0 | 4 |
| opengameart-sound-effect-9/metal-impact-sounds | 3 |
