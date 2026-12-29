# Duhallow Multipla Rally

A rally game on the real roads of Duhallow, Co. Cork, driven in a Fiat Multipla. Ten routes, plus free driving over the whole barony.

## Download for Windows

**[Download DuhallowMultiplaRally-Setup.exe](https://github.com/aidan-mitchell-645/duhallow-rally/raw/main/DuhallowMultiplaRally-Setup.exe)** (91 MB, 64-bit Windows)

1. Run the file. It installs just for you, needs no admin rights, and adds the game to the Start menu.
2. The app isn't signed, so Windows may warn about an unknown publisher. Choose **More info**, then **Run anyway**.

This build has not been tested on a real Windows PC yet. To remove it, uninstall it from Windows Settings like any other app.

SHA-256: `5c6f96efb6ca16afd636aeda95563042223ba9df5855d51d7f8eb0eb55f97495`

## Updates

From version 1.1.0 the game keeps itself up to date. Each time it starts it checks this repository. If there is a newer version, it downloads it, checks it against the checksum in `latest.json`, installs it and opens again. You can skip an update and play straight away, and the game works as normal offline. Versions older than 1.1.0 need this installer run once by hand.

Play solo, split screen with two to four players on one PC, or online with up to seven friends, on Windows, in a browser or on a phone.

## Play online

Choose **Play online**, put in your name and choose **Make a new race**. The lobby shows a code, a link and a QR code. Friends scan the QR code or open the link in any phone or computer browser, with nothing to install, or put the code into their own Windows game. Anyone can make a race; nobody's PC has to host. You can also play in a browser from the start, at https://duhallow-rally.onrender.com

- The races run on one small shared server. It sleeps when nobody is playing, so the first person in can wait about a minute.
- If your connection breaks, the game puts you back in the race by itself. After a longer break, open the link again and choose **Join this race now**.

## Your own race

Choose **Your own race** at the top of the list, then pick a start and finish. Tap the map, or type a village, shop, pub or Eircode. The game finds the way by road and shows it before you race. It works alone, in split screen and online. During a free drive, choose **Race from here** in the pause menu or on the map to race from wherever you are.

Eircodes: the full list is licensed, so only the 145 that people have added to OpenStreetMap are built in. For any other, the game links to Google Maps: copy the location there (two numbers, such as 52.17, -8.90) and paste it in, or tap the spot on the map. The game remembers it on that device.

## The towns

About 140 real shops, pubs, filling stations, Garda stations and halls stand where OpenStreetMap has them, in Kanturk, Newmarket, Millstreet, Boherbue, Ballydesmond, Rathmore and the villages. House colours and shopfront designs are guesses, and some businesses may have changed since they were mapped.

## Split screen

Connect the controllers and press any button on each. In the menu choose **Split screen**, then press **A** (Cross on PlayStation) on each controller to join, and **Start** to go. One player can use the keyboard.

## Controls

| Key | Action |
| --- | --- |
| W A S D or arrows | Drive |
| Space | Handbrake |
| R | Back on the road |
| C | Camera |
| M | Map (in free drive, click to go there) |
| H | Horn |
| F | The scan, to salute other drivers |
| Q / E | Change gear (manual) |
| Esc | Pause |

The whole game can be played from a controller. Press any button to wake it. In the menus: D-pad or left stick to move, A to choose, B to go back, bumpers to change race, Start to start the race. Typing a name or race code opens an on-screen keyboard.

Driving: triggers for go and brake, left stick to steer, A handbrake, B back on the road, X horn, D-pad up to scan, Y camera, bumpers for gears, View for the map, Start to pause. In free drive, move the ring on the map with the left stick and press A to go there.

## Changing the game

All the code is here. `CLAUDE.md` is the working guide, for people and for Claude, and `DEVELOPMENT.md` has the background. To run it from source: `node tools/serve.mjs`, then open http://127.0.0.1:8080.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Extra building footprints: Microsoft Global ML Building Footprints, ODbL. Elevation: Copernicus GLO-30, © DLR/Airbus, provided under Copernicus by the EU and ESA. A fan project, not connected with Fiat or with any shop or business shown.
