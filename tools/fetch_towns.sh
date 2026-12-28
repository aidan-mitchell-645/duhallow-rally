#!/bin/bash
# Named premises, car parks and street furniture from OpenStreetMap.
cd "$(dirname "$0")/../data/raw"; BB="(51.97,-9.36,52.40,-8.60)"
get(){ for i in 1 2 3 4 5; do c=$(curl -sS -m 45 -o $1.tmp -w "%{http_code}" --data-urlencode "data=[out:json][timeout:40];($2);out tags geom;" https://overpass.kumi.systems/api/interpreter); [ "$c" = 200 ] && mv $1.tmp $1 && return; sleep $((i*3)); done; echo "$1 FAIL $c"; }
get pois.json "nwr[shop]$BB;nwr[amenity]$BB;nwr[craft][name]$BB;nwr[office]$BB;nwr[tourism][name]$BB;nwr[leisure][name]$BB;nwr[healthcare]$BB;nwr[brand]$BB;"
get town_detail.json "way[building][name]$BB;way[building~\"^(retail|commercial|supermarket)$\"]$BB;node[highway~\"^(crossing|street_lamp)$\"]$BB;"
