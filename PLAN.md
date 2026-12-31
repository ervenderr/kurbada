# Marilaque ride: build plan

Status: **approved 2026-12-31**. Skeleton built. Shared rules for all builders are in CONTRACT.md.
`marilaque-ride` is a folder name, not the game's title.

## Goal

A browser game: ride a motorcycle in first person along 10 km of the real Marilaque road, at real distance and real time, with a choice of three bikes, live traffic and a GPS.

**Not in this version:** the rest of the Philippine Loop, ferries, side roads you can turn into, weather, night, multiplayer, mobile, saving, sound recordings of real bikes, makers' logos.

## The road

| | |
|---|---|
| Source | OpenStreetMap, checked 2026-12-31 |
| Mapped and connected | 20.0 km, from 14.6248, 121.2491 east to 14.5782, 121.3633 |
| Chosen stretch | km 5 to km 15 of that: 14.6126, 121.2861 to 14.6057, 121.3431 |
| Height | climbs and drops between 227 m and 544 m |
| Bends | 54 tighter than a 60 m radius, the most of the four stretches compared |
| Time at a steady 50 km/h | 12 minutes |

Heights come from the Copernicus 30 m model. It includes treetops and roofs, so raw slopes reach 49%. Smoothing over 150 m brings that to 20%, still too steep in places, so the road profile needs its own slope limit.

OpenStreetMap has only 639 buildings in the wider area, 4 fuel stops or restaurants, and no viewpoints. The road shape is real. **Most of the roadside will be generated to look right, not copied from the real place.**

## Done means all of these pass

| # | Check | Pass mark |
|---|---|---|
| 1 | Road position | Within 3 m of the OpenStreetMap line everywhere; length within 1% of the source |
| 2 | Real time | 10 km at a held 50 km/h takes 12:00, within 2% |
| 3 | Road surface | No slope over 15%, no step or gap a wheel would feel |
| 4 | Lean | Within 2° of `atan(v² / (g × radius))` in a steady turn; brief opposite steer on turn-in |
| 5 | Three bikes | Scooter, underbone, 400cc+. Measured 0 to 60 km/h and top speed within 10% of each bike's own spec |
| 6 | GPS | Distance left within 20 m; ETA within 10% when riding at the speed it assumes |
| 7 | Traffic | 10 simulated minutes with 30 vehicles, jeepneys and tricycles included, and none overlapping. Motorcycles filter past a stopped queue |
| 8 | Speed | 95th percentile frame time 17 ms or less at 1080p on this Mac, under 1% missed frames, resolution locked |
| 9 | Streaming | Full 10 km ride: no hitch over 50 ms, and memory flat after the first 2 km |
| 10 | Errors | None in the console over the full ride |
| 11 | Look | Five fixed viewpoints, each scored 7/10 or more by an agent that built none of it: road, plants, cockpit, light, "reads as a Philippine mountain road" |
| 12 | Real bikes | Modelled on the Honda Click125, Suzuki Raider R150 Fi and Kawasaki Dominar 400 under invented names (Tikling 125, Siklab 150, Kalakian 400): published specs matched, each recognisable without its label (7/10 or more), engine sound measured against the real engine's firing rate and character. Added 2026-12-31 at your request |

Check 11 is an opinion. You make the final call on look and riding feel.

## How it is built

- Three.js 0.187, Vite, plain JS, `node --test`: same as `manila-slice`.
- **Copied from `manila-slice`:** loop, renderer, adaptive resolution, input, jeepney, tricycle and sedan models, engine audio, benchmark and screenshot tools. `manila-slice` itself is not touched.
- **No physics engine.** The bike uses its own two-wheel model: engine force, drag, slope and brakes give speed; lean and speed give turn rate. Hitting something means a fall and a restart on the road.
- **Road:** converted once, offline. The game never calls a map server.
- **Streaming:** 250 m chunks along the road, built ahead of the bike and dropped behind it, each with a near and a far version.
- **No floating origin yet.** Over 10 km the rounding error is about 1 mm. The full loop will need it.
- **Bikes** are modelled in code: handlebar, gauges, mirrors, tank, hands. Working mirrors draw the scene again, so they run at low resolution and are the first thing cut if check 8 fails.

## Agents: 6 build, 3 check

| Builder | Owns |
|---|---|
| Road | `tools/build-route.mjs`, `src/road/`: road mesh, slopes, terrain, streaming |
| Roadside | `src/roadside/`: plants, houses, barriers, power lines, signs, sari-sari stores |
| Bike | `src/bike/`: riding model, lean, three specs, falls |
| Cockpit | `src/cockpit/`: bike models, gauges, mirrors, helmet camera, horizon lock |
| Traffic | `src/traffic/`: lanes, oncoming cars, overtaking, filtering |
| Rider info | `src/hud/`, `src/audio/`: GPS, ETA, bike menu, engine and wind sound |

The lead (me) builds the skeleton first, fixes the shared contract, and merges. Each builder works in its own worktree and edits only its own files.

| Checker | Covers |
|---|---|
| Rider | Checks 1 to 7 and 10, by riding the running game |
| Performance | Checks 8 and 9, alone on the machine so other agents do not skew it |
| Look | Check 11, from screenshots, comparing with the previous round |

Checkers never fix. Builders never grade their own work.

## The loop

1. Checkers run every check and report failures with proof: numbers, steps or a screenshot.
2. Each failure goes to the builder that owns the file.
3. The builder adds a failing test where logic is involved, then fixes the cause.
4. I merge and rerun **all** checks, not only the failed ones.
5. Repeat.

**It stops when** all 12 pass twice in a row, **or** after 6 rounds, **or** when the same check fails 3 rounds running with no improvement. In the last two cases you get the honest list of what still fails. No agent may loosen a pass mark or delete a test.

## Order

1. **Skeleton:** real road, plain bike, camera, benchmark. *Check:* you can ride 10 km.
2. **Parallel build:** six builders. *Check:* own tests pass, benchmark still under budget.
3. **Merge,** one at a time, benchmark after each.
4. **Loop** until it stops as above.
5. **You ride it.**

## Risks

| Risk | Handling |
|---|---|
| Photo-real look is limited by code-built bikes and plants | Free scanned plants and surfaces (Poly Haven, CC0); the cockpit gets the most detail because it is always on screen |
| Dense plants are the likeliest cause of lag | Instancing and far versions from the start; benchmark after every merge |
| Lean feels wrong even when the maths passes | You try it in step 5; tuning values sit in one file |
| Licences | Visible "© OpenStreetMap contributors" and Copernicus credit; every brand invented, the bikes too |

## What approving this allows

- Creating a git repo here and making **local** commits (worktrees need them).
- Installing the same npm packages as `manila-slice`.
- Downloading CC0 textures and plant models from Poly Haven, plus the OpenStreetMap and Copernicus data above.

Not allowed without asking again: push, deploy, or anything that costs money.
