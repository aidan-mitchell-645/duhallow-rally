# Duhallow Multipla Rally

A rally game on the real roads of Duhallow, Co. Cork, driven in a Fiat Multipla. Ten routes, plus free driving over the whole barony.

## Download for Windows

**[Download DuhallowMultiplaRally-Setup.exe](https://github.com/aidan-mitchell-645/duhallow-rally/raw/main/DuhallowMultiplaRally-Setup.exe)** (91 MB, 64-bit Windows)

1. Run the file. It installs just for you, needs no admin rights, and adds the game to the Start menu.
2. The app isn't signed, so Windows may warn about an unknown publisher. Choose **More info**, then **Run anyway**.

This build has not been tested on a real Windows PC yet. To remove it, uninstall it from Windows Settings like any other app.

SHA-256: `15b6c4f7f6ab5611d4ec06c0c9207b5218c0f9706457948cd3877b1736ea8d11`

## Updates

From version 1.1.0 the game keeps itself up to date. Each time it starts it checks this repository. If there is a newer version, it downloads it, checks it against the checksum in `latest.json`, installs it and opens again. You can skip an update and play straight away, and the game works as normal offline. Versions older than 1.1.0 need this installer run once by hand.

Play solo, split screen with two to four players on one PC, or online with up to seven friends.

## Host online

In the Windows game choose **Play online**, put in your name and choose **Host online**. The game shows a QR code and a link. Friends scan it or open it in any phone or computer browser, with nothing to install. Friends with the Windows game can paste the link there instead.

- Friends' browsers get the map and other big files from the game's public repository, through the free jsDelivr download network or GitHub, so joining doesn't depend on the speed of the link.
- Your PC runs the race, so keep the game open. The link is new each time and stops working when you stop hosting.
- No accounts, router or firewall changes are needed, so anyone with the Windows game can host. The game keeps up to two links open at once from two free services, Cloudflare [quick tunnels](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) and [localhost.run](https://localhost.run), and shows the first one that works. If one breaks, players carry on through the other. Neither promises to be up all the time.
- The QR code appears once the game has made a real race connection through the link. That usually takes seconds but can take minutes.
- The first time you host, the game downloads Cloudflare's connection tool (56 MB) and checks it. localhost.run works through the ssh program that comes with Windows, and may change the link now and then; the lobby always shows the current one.
- A player who loses the connection is put back in the race automatically. After a longer break, open the link again and choose **Join this race now**.
- If hosting gives trouble, `%APPDATA%\Duhallow Multipla Rally\host-log.txt` on the host's PC says what happened to the links and players.
- Anyone with the link can open the game while you are hosting. It gives access to the game only, not to anything else on your PC.

## Your own race

Choose **Your own race** at the top of the list, then pick a start and finish. Tap the map, or type a village, shop, pub or Eircode. The game finds the way by road and shows it before you race. It works alone, in split screen and online.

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
| Q / E | Change gear (manual) |
| Esc | Pause |

The whole game can be played from a controller. Press any button to wake it. In the menus: D-pad or left stick to move, A to choose, B to go back, bumpers to change race, Start to start the race. Typing a name or race code opens an on-screen keyboard.

Driving: triggers for go and brake, left stick to steer, A handbrake, B back on the road, X horn, Y camera, bumpers for gears, View for the map, Start to pause. In free drive, move the ring on the map with the left stick and press A to go there.

## Changing the game

All the code is here. `CLAUDE.md` is the working guide, for people and for Claude, and `DEVELOPMENT.md` has the background. To run it from source: `node tools/serve.mjs`, then open http://127.0.0.1:8080.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Extra building footprints: Microsoft Global ML Building Footprints, ODbL. Elevation: Copernicus GLO-30, © DLR/Airbus, provided under Copernicus by the EU and ESA. A fan project, not connected with Fiat or with any shop or business shown.
