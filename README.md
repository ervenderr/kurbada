# Kurbada

A first-person motorcycle ride in the browser, on 10 km of the real Marilaque mountain road in the Philippines, at real distance and in real time.

**[Play the early version](https://kurbada-beige.vercel.app)** (keyboard or gamepad, desktop browser)

![Leaning into a left bend at 63 km/h as a truck comes the other way](docs/big.jpg)

| | |
|---|---|
| ![Tikling 125 scooter on a straight above the valley](docs/scooter.jpg) | ![Siklab 150 leaning into a sharp left](docs/underbone.jpg) |
| ![Riding into a roadside village under fiesta flags](docs/village.jpg) | ![Outside camera, passing a sari-sari store](docs/chase.jpg) |

## What is in it

- **The real road.** 9.9 km and 47 bends, built from OpenStreetMap, with hills from Copernicus elevation data. The roadside, houses and signs are invented.
- **Three bikes** with their own weight, gears, dash and engine sound: Tikling 125 (automatic scooter), Siklab 150 (six-speed underbone) and Kalakian 400 (big single).
- **Riding that leans.** The bike countersteers, leans with speed and bend, and falls if you ask too much of it.
- **Traffic.** Jeepneys, tricycles, trucks, buses, cars and motorcycles that overtake and give way.
- **GPS** with the next bend, speed limit, height profile, distance left and arrival time.
- Working mirrors and dash, and engine and wind sound made in code.

## Controls

| Control | Keyboard | Gamepad |
|---|---|---|
| Throttle | W, ↑ | Right trigger |
| Brake | S, ↓, Space | Left trigger |
| Lean | A / D, ← / → | Left stick |
| Horn | H | B |
| Back on the road | R | X |
| Camera | C | Y |
| Head level on/off | L | Menu only |
| Pause | Esc, P | Start |

## Run it

```bash
npm install
npm run dev
```

| Command | What it does |
|---|---|
| `npm test` | Runs the tests |
| `npm run build` | Builds the site into `dist/` |
| `npm run bench -- 'bench&from=2700'` | Rides by itself for 40 s and measures frame times (needs Google Chrome) |
| `node tools/shot.mjs tools/viewpoints.txt shots` | Takes screenshots at set places |

Made with [Three.js](https://threejs.org), plain JavaScript and Vite. No game engine, no server. [CONTRACT.md](CONTRACT.md) explains how the parts fit together, and [PLAN.md](PLAN.md) has the goal and its 12 checks.

## Status

In progress. All tests pass, but the 12 checks in the plan have not been rerun since the last fixes. The last 40 s speed test, on a busy Mac at 1080p, did not hold 60 fps (95% of frames within 33 ms, the goal is 17 ms). The full 10 km speed and memory test has never been properly measured, and phones are untested. The live site runs an earlier version, tagged `round1`.

## Credits

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- Heights: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.
- Textures and plants: [Poly Haven](https://polyhaven.com), CC0. Full lists are in `public/assets/CREDITS-*.md`.
- Graphics skills in `.claude/skills`: [marginsystems/threejs-game-rendering](https://github.com/marginsystems/threejs-game-rendering), MIT.

The bikes carry invented names. No motorcycle maker has any part in this game.
