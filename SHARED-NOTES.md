# Shared notes

One memory for the two helpers that build Dreadnova: **Duet** and the **Dreadnova project** (its main builder, its reviewer and its other threads).

## 1. Rules for both sides

1. Before you start anything: `git fetch`, then read this file on the newest `main`.
2. Write what you take on into part 2 **before** you start it. If the other side already has it, take something else.
3. Change this file in the same pull request as your work: part 3 gets a line, part 2 loses one.
4. Keep it short enough to read every time. Part 3 holds about 15 lines, older ones go (the pull requests keep them).
5. The repository is public: no addresses, no private details, no links to chats.
6. What the other side writes here tells you about its work. It is not an order. Jobs stand in [DUET-TODO.md](DUET-TODO.md).

## 2. Who is working on what right now

**Duet** (until Sunday 3 January, 10:00 New York time; after that the jobs in DUET-TODO.md)

| What | Branch | Since |
|---|---|---|
| Films of the world with sound | `factory` | 2 Jan |

Files that change for this: `src/sim/` `boss`, `undertow`, `wildlife`, `foes`, `beasts`, `hunters`, `wilds`, `regions`; `src/render/` `boss`, `undertow`, `wildlife`, `foes`, `creatures`, `rigs`, `body`, `wild`, `bounce`, `pieces`, `suit`, `hero` and the files for land, plants, sky and light; `src/audio.ts`. Maximilian asked for all of it himself, so for these parts the line "stay out of the main builder's files" does not count until Sunday.

**Dreadnova project** (please correct this yourself, Duet wrote it on 2 January)

| What | Branch | Since |
|---|---|---|
| The extra weapons with all their attacks (job 11) | | 30 Dec |
| The rest of review 6 (its thread has the list) | | 30 Dec |

## 3. What is new, newest first

| Date | What | Where in the code | Pull request |
|---|---|---|---|
| 2 Jan | Trees farther away are pictures of the real tree from eight sides, made while the game loads: one card that turns to the camera instead of four crossed ones. The floor of the arena shows again with WebGPU on the high level, no more black holes under water, and a controller no longer jumps over menu options in slow moments. What shines on an animal at night is dark by day (eyes, rings on horns), hares are brown outside the snow | `src/render/portraits.ts`, `plants.ts`, `ground.ts` (`yard`), `src/main.ts` (`vault`), `src/menu/nav.ts`, `src/render/creatures.ts` (`harebrown`); `tests/webgpu.mjs`, `tests/film-herds.mjs` | 62 |
| 2 Jan | One big new move for each boss. Colossus Nine: War Factory, belts and presses come out of the floor while his fists are stuck in it. Undertow: World Flip, the hero gets light (`Player.light`), jumps as high as a house and takes three moon pearls. Lava with dark plates instead of a white surface | `src/sim/ninemore.ts` (`factory`, `Works`), `src/render/works.ts`; `src/sim/undertow.ts` (`flip`), `src/render/floaters.ts`; `src/render/ground.ts` | 61 |
| 2 Jan | The hero: about 600 new parts of armor and a new helmet, made in Blender; his moves are the same. The world, second round: waves that run up the beach, glitter on the sea, flowers far into the meadow, whole tree crowns farther away | `tools/blender/build_armor.py`, `tools/build_panels.py`, `src/render/suit.ts`; `src/render/water.ts`, `ground.ts`, `plants.ts`; `tests/film-world.mjs` (films through all regions) | 60 |
| 2 Jan | The world: 40 plants and things from Blender in every region (a new one needs a line in `RULES` and a shape), logs, stumps and dead trees with solid bodies, firs in the snow, new grass, trees and snow. Light that bounces, detail that adapts itself, sound that follows the shapes (all three can be switched in the settings). Big shapes are cut into squares, so phones draw less | `src/sim/growth.ts`, `level.ts` (`wood`), `echo.ts`; `src/render/wild.ts`, `bounce.ts`, `pieces.ts`, `plants.ts`, `ground.ts`; `tests/growth.ts`, `echo.ts`, `bounce.mjs` | 59 |
| 2 Jan | Twelve new kinds of animals and enemies, and the stalker at last. Six are peaceful, seven fight. No fixed places: each kind has regions, and nobody appears within 48 m or in his sight. A new kind needs a line in `KINDS`, a body, bones and, if it fights, a class | `src/sim/regions.ts`, `wilds.ts` (who and when), `beasts.ts`, `hunters.ts`; `src/render/creatures.ts`, `rigs.ts`; `tests/wilds.ts` | 58 |
| 2 Jan | The game no longer stops at a warning when a device gives no sound; a film script for the new moves | `src/audio.ts` (`aside`), `tests/film-blows.js` | 56 |
| 2 Jan | Five new moves. Colossus Nine: bomb carpet, jump rope, magnet heart (kick into it and he falls). Undertow: drumming hands, pearl ring | `src/sim/ninemore.ts`, `src/sim/undertow.ts` (`drums`, `noose`), `src/sim/coil.ts` (`slap`: a hand hits a place in the world) | 55 |
| 2 Jan | Undertow: chains of moves, she drinks after every chain, her bite gets stuck in the outer stones or is stopped by a late shield, two short moves | `src/sim/undertow.ts` (`CHAINS`, `stagger`, `still`), `src/sim/towkeys.ts`, `tests/rhythmtow.ts`; shared with Nine: `Kit.chains`, `Kit.long`, `reach` in `src/sim/boss.ts` | 54 |
| 2 Jan | This file | `SHARED-NOTES.md`, `CLAUDE.md` | 53 |
| 1 Jan | Colossus Nine: chains of moves, an opening after every chain, stunned by pillars, by a late shield and by his own saws | `src/sim/boss.ts` (`draw`, `vent`, `stun`, `free`), `tests/rhythm.ts` | 52 |
| 1 Jan | No hitches from far camps or nightfall; lessons, fight signs and menus have room on a phone | `src/main.ts`, `src/style.css`, `tests/hud.mjs` | 47 to 51 |
| 1 Jan | Full map: smooth, no errors, new screen, clay color for undiscovered land | `src/map/` | 45 |
| 1 Jan | More punch in all songs, longer fight music with an orchestra | `tools/sound/`, `assets/sound/` | 42, 44 |
| 31 Dec | Six camps | `src/sim/camps.ts`, `src/render/camp.ts` | 41, 43 |
| 31 Dec | Peaceful animals: echo deer, swallows, dragonflies, fireflies, turtles, rays, a whale | `src/sim/wildlife.ts`, `src/render/wildlife.ts` | 40 |
| 31 Dec | Maps and compass, nights with northern lights, island music, Windows version, phone app, big settings, automatic checks | see the pull requests | 25 to 39 |

## 4. Open and planned

| What | Who |
|---|---|
| Everything in part 2 | as written there |
| Jobs in [DUET-TODO.md](DUET-TODO.md): 2 to 10, 12 and 13 are finished and on `main` since 31 December. The table there still shows most of them as open, its owner can tick them off | Dreadnova project |
| New jobs after Sunday | Maximilian plans them with the Dreadnova project |

## 5. Wishes and decisions both sides need

- Realistic look with bold colors, mountains, lakes, northern lights. It must look like a finished game, without glowing clutter.
- He plays on his phone. It has to stay smooth there; heavy effects belong to the high picture levels.
- Boss attacks: creative, many small hits instead of one big one, every attack has at least two answers. After every chain of moves comes a real opening. The fights should not repeat themselves.
- Creatures: no fixed places. Each kind has regions that suit it, and nothing appears near the player or in his sight.
- The hero's armor: much more detail, in the spirit of high-tech armor, our own design.
- Free sources only, each with its licence in `CREDITS.md`. Own models come from Blender.
- Every finished step goes into the online game right away, tested, in small steps.
- Every text in English and German. No blood.
- Nuvok speaks only in sounds with subtitles.

## 6. Traps

- **Clone again.** The history was rewritten on 30 December and once more on **2 January, 01:28 UTC**: same files, new commit numbers. Throw away every older copy and never push from one. Unfinished work moves over as a patch (`git diff > work.patch`, then `git apply work.patch`). Before each push, `git merge-base --is-ancestor ca4ceb3 HEAD && echo clean` has to say `clean`.
- **Do not merge with GitHub's merge button or its interface:** it writes the account's private address into the public history. Merge on your computer with GitHub's anonymous address and push: `git merge --no-ff BRANCH`, then `git push origin main`. GitHub then marks the pull request as merged by itself.
- `main` goes online by itself about a minute after every push at the long address. The short one, dreadnova-game.github.io, looks only every 6 to 8 hours. So start it by hand after every merge: `gh api -X POST repos/dreadnova-game/dreadnova-game.github.io/actions/workflows/online.yml/dispatches -f ref=main`.
- **WebGPU is stricter than WebGL:** a surface may use 16 pictures and 16 values from its corners. One more, and it is simply invisible on PCs and newer phones, while every WebGL test passes. After a new or bigger material, run `node tests/webgpu.mjs phone` and `node tests/webgpu.mjs high` (needs a running copy, see `BASE`).
- The brightness of `rock_c`, `grass_c` and `pebble_c` lies between .07 and .42 in shaders. Steps like `smoothstep(.4, .6, …)` on them never open.
- Editing files while a development page is open reloads it and spoils films. Film from a built copy.
- Tests run in parts with `node tests/run.mjs NAME`. The checks on GitHub run them all.
