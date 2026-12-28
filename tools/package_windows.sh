#!/bin/bash
# Builds dist/DuhallowMultiplaRally-win64.zip from the official Electron runtime (checksum verified).
set -e; cd "$(dirname "$0")/.."; V=39.0.0; Z=tools/electron-v$V-win32-x64.zip
[ -f $Z ] || curl -sSL -o $Z https://github.com/electron/electron/releases/download/v$V/electron-v$V-win32-x64.zip
curl -sSL https://github.com/electron/electron/releases/download/v$V/SHASUMS256.txt | grep "electron-v$V-win32-x64.zip" | sed "s#\*.*#$Z#; s#  *# *#" | sha256sum -c
D="dist/Duhallow Multipla Rally"; rm -rf "$D"; mkdir -p "$D"; python3 -c "import zipfile,sys;zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])" $Z "$D"
mv "$D/electron.exe" "$D/Duhallow Multipla Rally.exe"; rm -f "$D/resources/default_app.asar"; find "$D/locales" -name '*.pak' ! -name 'en-*' -delete
mkdir -p "$D/resources/app"; (cd server; npm ci --omit=dev --silent); mkdir -p "$D/resources/app/server/node_modules"; cp server/server.mjs "$D/resources/app/server/"; cp -r server/node_modules/ws "$D/resources/app/server/node_modules/"; cp desktop/*.cjs desktop/update.html desktop/package.json "$D/resources/app/"; cp -r game "$D/resources/app/game"; rm -f "$D/resources/app/game/package.json"
rm -f dist/DuhallowMultiplaRally-win64.zip; (cd dist; python3 -m zipfile -c DuhallowMultiplaRally-win64.zip "Duhallow Multipla Rally"); ls -la dist/*.zip
