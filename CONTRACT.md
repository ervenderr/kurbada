# Shared contract

Read PLAN.md first (goal, 12 checks). This file is what the modules may rely on. Only the lead edits it, `src/main.js`, `src/modules.js`, `src/config.js`, `src/bench.js`, `src/core/{loop,streamer,events,autopilot}.js`, `tools/{bench,chrome,shot}.mjs`, `tools/viewpoints.txt`, `package.json` and `test/world.js`.

## Units and signs
Metres, seconds, radians. Y up, +X east, -Z north. Yaw 0 faces +Z; forward is `(sin yaw, cos yaw)`. Right is `(-cos yaw, 0, sin yaw)`.
`s` is metres from the start. `offset` is metres right of the centre line. Positive curvature bends **left**. `lean`, `steer` and `offset` are positive to the **right**. Traffic keeps **right**: your lane's centre is `+1.75`, oncoming is `-1.75`. The finish is at higher `s`.

## Modules
`create(ctx)` (may be async) returns `{ fixedUpdate?(dt), update?(dt, alpha) }`. `fixedUpdate` is always 1/60 s and only runs while riding. `update` too, plus once before the first frame. Order: road, roadside, bike, traffic, cockpit, hud, audio.
Your own numbers go in your own `config.js`. Logic must run in Node: `ctx.headless` is true in tests, where there is no DOM, renderer or textures.

## ctx
- `scene`, `camera`, `renderer`, `loading` (THREE.LoadingManager), `events`.
- `input`: `throttle` 0..1, `brake` 0..1, `steer` -1..1, `lookX/lookY` (mouse pixels), `padLookX/padLookY`, `take('reset'|'horn'|'camera'|'horizon')`.
- `settings`: `{ bike, horizonLock: 0..1, volume: 0..1, mirrors, mouseLook }`, changed live by the menu.
- `game`: `state` (`menu`, `riding`, `finished`), `play()`, `pause()`, `restart(s?)`.
- `route`: `length`, `laneWidth`, `halfWidth` (3.5), `shoulder` (1.5), `at(s, out?)` -> `{ x, y, z, yaw, curvature, grade }`, `place(s, offset, out?)`, `project(x, z, hintS?, reach?)` -> `{ s, offset }` or null, `groundHeight(x, z)` (what you see and stand on), `surveyHeight(x, z)`. It is slow-ish without a hint: never call hint-less `project` or `groundHeight` many times per frame.
- `streamer.add({ name, *build(chunk) })`: chunk is `{ index, from, to }`; the generator returns `{ object, setNear?(on), dispose?() }`. **`yield` at least every 1 ms of work.** Dispose what you made, never shared geometry or materials. Everything must be the same each time a chunk is rebuilt (seed by chunk index).
- `bike`: `kind`, `spec`, `s`, `offset`, `position`, `yaw`, `lean`, `pitch`, `speed` (m/s), `steerAngle`, `throttle`, `brake`, `rpm`, `gear`, `state` (`riding`, `fallen`), `choose(kind)`, `reset(s?, offset?)`, and `view` = `{ position, yaw, lean, pitch }`, smoothed for drawing. **Anything drawn uses `view`.** `input.steer * spec.maxLean` is roughly the lean it settles at. At exactly 0 it holds the lean the bend needs, without steering back to the lane.
- `route.place(s, offset).y` is the drawn, crowned and banked surface out to 8 m; `route.at(s).y` is the centre line. `route.bump?.(s, offset)` is surface roughness in metres, not included in any height. A ditch runs at |offset| 5.15 to 6.05 on the uphill side.
- `roadside.barriers`: `[{ from, to, side, offset }]`, `offset` being the signed position of the rail's face.
- `roadside.flattenTrees(eye, draw)`: runs `draw()` with every tree as a flat picture, for the mirrors' camera `eye`. Not there when headless.
- `bike.footDown`, `bike.surface` (`asphalt`, `shoulder`, `ground`), `bike.slip` 0..1. Lean reaches about 1.3 while fallen.
- `traffic.clear(s, radius)` empties a stretch.
- `traffic.list`: `[{ id, kind, s, offset, dir (1 with you, -1 oncoming), speed, position, yaw, half: { x, z } }]`.
- Bike kinds are `scooter`, `underbone`, `big` (400cc+). Specs in `src/bike/config.js`: `name, cc, mass, topSpeed, to60, brake, maxLean, seat, seatHeight` stay available to everyone. `seat` is the height of the rider's eyes, `seatHeight` that of the seat itself. `RIDER_ENGINES` in `src/audio/config.js` and `RIGS` in `src/cockpit/config.js` repeat idle and redline: keep the three in step.

## Events
`ready {}`, `state { state }`, `bike { kind }`, `fall { reason, speed }` (`grip`, `barrier`, `vehicle`, `offroad`), `finish {}`, `horn { position }` (from the player or traffic), `pass { id, gap }` (you passed a vehicle closely).

## Rules
- Units of work, comments and naming like the existing code: small functions, a comment only for a why.
- Frame budget: 60 fps at 1080p on an M5. Shares, at the busiest spot: road 150 draw calls and 500k triangles, roadside 120 and 900k, traffic 80 and 300k, cockpit 40 and 150k plus mirrors. CPU per frame for each module 1 ms or less.
- Share materials. Use InstancedMesh or merged geometry. No allocation per frame in hot loops.
- Free assets only from Poly Haven (CC0), reduced before they go in: 1k textures or smaller as webp, plants under 3k triangles near and 300 far. Put them in `public/assets/<module>/`, 12 MB at most per module, and list them in `public/assets/CREDITS-<module>.md`. New npm packages: none, unless the lead agrees. A one-off build tool may use `npx`.
- The three player bikes are modelled on real ones but carry invented names: Tikling 125, Siklab 150 and Kalakian 400. No maker's name, logo or artwork anywhere a player can see. Signs and shop names are invented.
- Never loosen a test or a pass mark.

## Graphics guide
The user asked for these skills to be used: `.claude/skills/{threejs-photogrammetry,threejs-game-rendering,threejs-polyhaven-sky}/SKILL.md` (from github.com/marginsystems/threejs-game-rendering, MIT, commit 06f354b). Read the one that fits before changing how something looks. Where they disagree with this file, this file wins:
- **Trees, grass, banks (roadside), soil and asphalt (road):** the weakest scores. Start from scanned Poly Haven plants and surfaces (`threejs-photogrammetry/scripts/fetch_scan.py`, `--plan` first, into a git-ignored folder). Choose species that grow in the Philippine uplands; no pines or temperate trees. Then reduce them to the sizes in Rules: real branch and leaf photographs on near models, far pictures rendered from those same models, so near and far match. The 4K default is for sources only.
- **Leaves:** match the alpha test in the colour and shadow passes, keep cut-out coverage in the mipmaps, and check them against bright sky while moving.
- **Sky (cockpit):** a photographic sky is optional and must beat the present painted one in before and after pictures, with the sun, haze and shadows lined up. Shipped size at most 3 MB: a graded webp for the background and a small HDR for light, never the 4K HDR file.
- **Not for this game:** Blender bakes and light probes (10 km of open road, live sun), `threejs-game-rendering`'s fallback of doubling the resolution, and any cloud GPU service: nothing of this project is uploaded anywhere.
- Every download goes in the module's CREDITS file.

## Commands
- `npm test`, `npm run bench -- 'bench&from=6000'`, `node tools/shot.mjs tools/viewpoints.txt shots` then look at the pictures with Read.
- Scenes for `shot.mjs` can use `await go(metres, offset)`, `await ride(kmh, seconds)`, `g` (ctx), `await press('horn')`. Write your own scene files in `shots/` (git-ignored).
- Only one Chrome runs at a time on this machine, so these commands may wait for a turn. Keep each run short and do not run `bench=full`.
