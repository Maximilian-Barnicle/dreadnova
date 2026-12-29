# Dreadnova

A single-player open-world shooter for phone and PC browsers. Third person is parkour with weak plasma pistols, first person is slower and hits hard.

![Colossus Nine, the first boss](docs/colossus-nine.jpg)

## Run it

```
npm install
npm run dev        # play while developing
npm run build      # finished game in dist/
npm test           # automatic tests of movement and boss fights
```

Add `?webgl` to the address to use WebGL 2 instead of WebGPU.

## Where things are

| Folder | What it holds |
|---|---|
| `src/sim` | Rules, movement, physics, bosses. Runs without graphics |
| `src/render` | Everything you see |
| `src/music.ts`, `src/audio.ts` | Music and sounds, made in the browser |
| `tools/blender` | Scripts that build the 3D models |
| `tests` | Automatic tests and screenshot tools |

Sources of the free assets are in [CREDITS.md](CREDITS.md).
