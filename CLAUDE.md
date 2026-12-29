# Duhallow Multipla Rally

A browser and Windows rally game on an accurate map of Duhallow, Co. Cork. Plain ES modules and Three.js: no bundler, no framework, nothing to compile. Edit a file in `game/` and reload.

This repository is public. Keep names of private people, email addresses, real number plates and keys out of it.

## Run it

    node tools/serve.mjs            # http://127.0.0.1:8080

## Where things are

| Path | What it holds |
| --- | --- |
| `game/js/core.js` | Map decoding, ground height, solid objects (`PROPS`), and `YARD`: single placed vehicles (kind, x, z, yaw, length, width) |
| `game/js/yard.js` | Models of those vehicles: broken-down Multipla, red Transit, Porsche 924 |
| `game/js/scenery.js` | Landscape, built in chunks around the car (`buildNear`) |
| `game/js/towns.js` | Shopfronts, forecourts, street furniture. Shop brands are in the `BRAND` list |
| `game/js/car.js`, `physics.js` | The Multipla and how it drives (120 steps a second) |
| `game/js/race.js` | Routes and rivals |
| `game/js/plan.js` | Custom races: place and Eircode search, and finding the way by road. A custom race is only its id, `c:x1:z1:x2:z2`; look any race up with `routeOf(id)` in `main.js` |
| `game/js/main.js`, `padnav.js` | Menus, HUD, cameras; controller navigation of every menu |
| `game/js/net.js`, `server/` | Online play |
| `game/data/world.js`, `towns.js`, `eircodes.js` | Generated map data. Never edit by hand |
| `desktop/` | Windows app (Electron) and its updater |
| `tools/` | Map builders, installer, tests |

Units are metres: x is east, z is south, y is up. Yaw 0 faces +z.

## Common changes

- **Wrong shop, pub or building:** edit the corrections in `tools/build_towns.mjs`, then run `node tools/build_towns.mjs`. Look at `git diff --stat`, and check that only what you meant to change has changed. Kanturk's Centra and Hickeys in Dromahane are examples.
- **Add a vehicle somewhere:** model it in `yard.js`, and add a line to `YARD` in `core.js`.
- **Roads or terrain:** `tools/build_world.py` needs `pip install numpy scipy pyproj shapely pillow tifffile imagecodecs`, then `tools/fetch_dem.sh` and `tools/fetch_ms.sh` (large downloads left out of the repository). It takes a while. Run `build_towns.py` and `build_towns.mjs` after it.
- **More Eircodes:** `tools/fetch_eircodes.sh`, then `tools/build_eircodes.py` (needs pyproj). They come only from OpenStreetMap; don't add any from the licensed Eircode database or from Google.
- Anything on a menu must also work from a controller and by touch.

- **Online play:** one shared server on Render, https://duhallow-rally.onrender.com, set up by `render.yaml` and running `server/server.mjs`. A push that changes `server/` or `game/` redeploys it by itself in a few minutes, and interrupts races for a moment. The browser version there is always the latest `main`, so test before pushing. The Windows game finds the server through the `dmr-server` tag in `game/index.html`; keep the messages between `net.js` and the server compatible with the last few Windows versions. The free plan sleeps after 15 quiet minutes and has a monthly limit on traffic.
- **Quick loading:** `game/js/boot.js` fetches the files listed in `BIG` (`server/server.mjs`) from this repository's `main` branch by way of jsDelivr or GitHub, and checks them against the server's copy.

## Check it

    node tools/test_drive.mjs                                        # drives all ten routes with the real physics
    node tools/tests/cam.mjs name:x,z,height,toX,toZ,toHeight,fov    # picture of a place: dist/shots/y_name.png
    node tools/tests/padtest.mjs menu                                # controller; also map, split, net
    node tools/tests/split.mjs 2                                     # split screen, 2 to 4 players
    node tools/tests/phone.mjs port                                  # touch; or land
    node tools/tests/custom.mjs mouse                                # making your own race; also pad, phone, split, net, free, freepad, freenet
    node tools/tests/drops.mjs cut                                   # connection breaks in a race; also freeze, gone, late
    node tools/tests/join.mjs public                                 # loading time through a slow hosting link; also slow, link, bad, before
    node tools/tests/scan.mjs look                                   # the scan (hand salute); also keys, net
    node tools/tests/ram.mjs                                         # placed objects are solid

These use Playwright with Chromium. `tools/tests/mp.mjs` and `custom.mjs net` test online play and need the server running (`cd server && npm ci && PORT=8091 npm start`). Always look at a picture of what you changed.

## Release it

Pushing code alone changes nothing for players. The installed Windows game reads `latest.json` on `main` when it starts, and updates itself if the version there is higher than its own.

    tools/release.sh 1.2.0          # needs makensis and 7z (apt install nsis 7zip), takes about 5 minutes

Then commit everything and push to `main`. The installer, `latest.json` and `README.md` must go in the same commit. Choose a version higher than the one in `latest.json`.

- **Whatever is on `main` gets installed on players' PCs without asking.** Test first, and never point `latest.json` at a build that hasn't been run.
- Each release adds about 90 MB to the history, so group small changes into one release. `git clone --depth 1` keeps downloads small. GitHub refuses files over 100 MB.
- The browser version on claude.ai is a separate copy of `game/`. A push here doesn't update it.
