#!/bin/bash
# Copernicus GLO-30 heights for build_world.py (about 80 MB)
set -e; cd "$(dirname "$0")/../data/raw"
for n in 51 52; do for w in 09 10; do t=Copernicus_DSM_COG_10_N${n}_00_W0${w}_00_DEM; [ -s dem_${n}_$w.tif ] || { curl -fsSL -o dem.tmp https://copernicus-dem-30m.s3.amazonaws.com/$t/$t.tif; mv dem.tmp dem_${n}_$w.tif; }; done; done; ls -la *.tif
