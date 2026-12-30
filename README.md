# Fowler Momentum

Third person parkour with Kestrel, in the same universe as Peak Fowler. Browser, Three.js, Vite, TypeScript, single player.

Movement feel and animation quality come first. Content comes after.

## Run it

```sh
npm install
npm run dev      # http://127.0.0.1:5173
npm test         # movement checks, no browser needed
npm run build    # type check and production build in dist/
```

## Controls

| Action | Keys | Gamepad |
|---|---|---|
| Move | WASD | Left stick |
| Look | Mouse (click to capture) | Right stick |
| Sprint | Shift | RT or L3 |
| Jump, and again in the air | Space | A |
| Restart at the current station | R | |
| Tuning panel | ` | |

## How it is put together

| Folder | Job |
|---|---|
| `src/config.ts` | Every tuning value. The debug panel is generated from it |
| `src/sim` | Movement state machine and physics. No rendering in here |
| `src/physics` | Exact boxes and bent walls, ray, sphere and capsule queries |
| `src/level` | The playground as plain data, plus its greybox look |
| `src/render` | Stage, camera |
| `src/debug` | Tuning panel and readout |
| `assets` | Kestrel and the README that describes her |

The simulation runs in fixed ticks of 1/120 s. Drawing interpolates between ticks.

## Session log

### Session 1: greybox and movement feel

- Playground with every course in greybox: sprint straight, stairs and rooftops, gaps, vault line, ledges, wall runs, drop tower, slides, arena.
- Run, sprint, plant and pivot, momentum through turns, slopes and stairs.
- Jump with a take-off crouch, light apex, heavy fall, early release cut, coyote time, jump buffer, one air jump.
- Follow camera with look-ahead, sprint FOV, wall avoidance and landing dip.
- Measured: 1.65 m full jump, 0.43 s up and 0.36 s down. 6.0 m of distance at a run, 9.3 m at a sprint. Every gap on the course is cleared by a test.
