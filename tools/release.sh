#!/bin/bash
# tools/release.sh 1.2.0 : builds the Windows installer for that version and updates latest.json and the checksum in README.md.
# Then commit and push. Installed games read latest.json on the main branch when they start, and update themselves if its version is higher than theirs.
set -e; cd "$(dirname "$0")/.."; V=$1; [[ $V =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "usage: tools/release.sh 1.2.0"; exit 1; }
O=$(sed 's/.*"version": "\([^"]*\)".*/\1/' latest.json); [ "$V" != "$O" ] && [ "$(printf '%s\n' "$O" "$V" | sort -V | tail -1)" = "$V" ] || { echo "The version must be higher than $O, or nobody's game will update."; exit 1; }
sed -i "s/\"version\": \"[^\"]*\"/\"version\": \"$V\"/" desktop/package.json; tools/package_windows.sh; (cd tools; makensis -V2 installer.nsi)
command -v 7z >/dev/null || { echo "7z is needed to check the installer (apt install 7zip)"; exit 1; }
T=$(mktemp -d); 7z x -y -o"$T" dist/DuhallowMultiplaRally-Setup.exe >/dev/null; rm -rf "$T/\$PLUGINSDIR"; diff -rq "$T" "dist/Duhallow Multipla Rally" | grep -v "^Only in $T: Uninstall.exe" && { echo "The installer does not hold exactly what was built"; exit 1; }; rm -rf "$T"
F=DuhallowMultiplaRally-Setup.exe; mv dist/$F $F; N=$(stat -c %s $F); [ $N -lt 100000000 ] || { echo "$N bytes: GitHub refuses files over 100 MB"; exit 1; }
H=$(sha256sum < $F | cut -d' ' -f1); printf '{ "version": "%s", "size": %s, "sha256": "%s" }\n' $V $N $H > latest.json; sed -i "s/^SHA-256: .*/SHA-256: \`$H\`/" README.md; cat latest.json
