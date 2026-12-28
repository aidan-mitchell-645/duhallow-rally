#!/bin/bash
cd "$(dirname "$0")/../data/raw"
for i in $(seq 12); do c=$(curl -sS -m 40 -o roads_e.tmp -w "%{http_code}" --data-urlencode 'data=[out:json][timeout:35];way[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|track)$"](51.97,-8.66,52.40,-8.60);out geom;' https://overpass.kumi.systems/api/interpreter); [ "$c" = 200 ] && mv roads_e.tmp roads_e.json && break; sleep 5; done; echo "east $c"
