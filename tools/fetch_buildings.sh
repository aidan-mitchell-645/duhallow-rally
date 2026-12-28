#!/bin/bash
# Fetch OSM buildings in 24 tiles, 2 at a time, resumable.
cd "$(dirname "$0")/../data/raw/bld"
one(){ f=$1_$2.json; [ -s $f ] && exit 0
 s=$(python3 -c "print(51.97+$1*.1075)"); n=$(python3 -c "print(51.97+($1+1)*.1075)"); w=$(python3 -c "print(-9.36+$2*.11667)"); e=$(python3 -c "print(-9.36+($2+1)*.11667)")
 for i in $(seq 8); do c=$(curl -sS -m 40 -o $f.tmp -w "%{http_code}" --data-urlencode "data=[out:json][timeout:35];way[building]($s,$w,$n,$e);out geom;" https://overpass.kumi.systems/api/interpreter)
  [ "$c" = 200 ] && mv $f.tmp $f && echo "$f ok" && exit 0; sleep $((i+RANDOM%3)); done; echo "$f FAIL $c"; }
export -f one
for r in 0 1 2 3; do for c in 0 1 2 3 4 5; do echo $r $c; done; done | xargs -P2 -L1 bash -c 'one $0 $1'
