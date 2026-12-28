# How the game is built

The short working guide is in `CLAUDE.md`. This file has the background.

## Play
- Windows: run `DuhallowMultiplaRally-Setup.exe`. It is unsigned, so SmartScreen may ask: More info, then Run anyway. F11 is full screen.
- From source: `node tools/serve.mjs`, then open http://127.0.0.1:8080

- Phones: open the browser version. Touch controls appear by themselves.

## Split screen
Two to four players on one machine, any mix of controllers plus one on the keyboard. In the menu choose **Split screen**, then each player presses A to join. Everyone after the first finisher has 90 seconds to get home. It can't be combined with online play.

Everything works from one controller: menus, options, online play (with an on-screen keyboard), the big map and pause. `game/js/padnav.js` holds the menu navigation.

## Online play
Up to 8 players, by five-letter code. `game/js/net.js` has two carriers:
- On claude.ai the page's live room is used. Players must be signed in and invited with Share.
- Anywhere else it uses `server/server.mjs`, which serves the game and relays positions: `cd server && npm install && npm start`. A `Dockerfile` is included; any host that runs a container with WebSockets and HTTPS will do. Run one instance, since rooms live in memory.
- The Windows game can host: it runs the same server on the player's PC and opens a temporary public link to it (`desktop/host.cjs`).
- To point another copy (such as the desktop build) at a server, put its `wss://.../ws` address in the `dmr-server` meta tag in `game/index.html`.
Free hosting: `render.yaml` sets it up on Render (sleeps after 15 idle minutes, about a minute to wake).
Each player's own machine decides their position and time, so it suits friends, not prize racing.

## What is real and what is made up
Real (OpenStreetMap, Copernicus GLO-30): barony boundary, roads with numbers and names, hills, rivers, railway, forestry, building footprints (gaps filled from Microsoft's aerial-photo footprints), place names, castles, wind turbines, and about 140 named shops, pubs, filling stations, Garda stations and halls on their own buildings.
Guessed: house colours, window and door styles, floor counts where unmapped, shopfront designs (names are in plain lettering, not logos), stock in windows, which bays have a parked car, most lamp posts, and the shape of 11 shops whose building is not mapped.
Generated: field boundaries and hedges, individual trees, cattle, building colours and heights, exact road widths, road surface markings, the rivals.

## Layout
- `server/` the game server
- `game/js/core.js` map decoding and ground queries; `scenery.js` landscape; `car.js` the Multipla; `physics.js` handling and engine specs; `race.js` routes and rivals; `main.js` menus, camera, HUD; `audio.js` sound
- Towns: `tools/fetch_towns.sh` and `tools/fetch_ms.sh` download; `tools/build_towns.py` then `tools/build_towns.mjs` write `game/data/towns.js` (run them after `build_world.py`). `game/js/towns.js` draws it all; brand colours are the `BRAND` list there.
- `desktop/` the Windows app (Electron): `main.cjs`, and `updater.cjs`, which updates the game from this repository when it starts
- `tools/build_world.py` compiles `data/raw` into `game/data/world.js`. Races are the `spec` list in that file.
- `tools/test_drive.mjs` drives every route with the real physics. `tools/release.sh` builds the Windows installer.

## Licences
Map data (c) OpenStreetMap contributors, ODbL. Extra building footprints: Microsoft Global ML Building Footprints, ODbL. Elevation: Copernicus GLO-30, (c) DLR/Airbus, provided under Copernicus by the EU and ESA. three.js and Electron: MIT. Overpass font: OFL. Fiat and Multipla are trademarks of their owner; selling the game would need their permission. The same goes for the shop and brand names on the buildings.
