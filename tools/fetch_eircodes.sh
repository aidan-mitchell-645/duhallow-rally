#!/bin/bash
# The Eircodes that people have added to OpenStreetMap (ODbL). The full Eircode list is licensed and is not used here.
cd "$(dirname "$0")/../data/raw"; for ep in https://overpass.kumi.systems/api/interpreter https://overpass-api.de/api/interpreter; do
curl -fsS -m 100 -o eircodes.tmp --data-urlencode 'data=[out:json][timeout:90];nwr["addr:postcode"](51.97,-9.36,52.40,-8.60);out tags center;' $ep && mv eircodes.tmp eircodes.json && break; done; ls -la eircodes.json
