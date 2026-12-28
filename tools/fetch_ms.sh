#!/bin/bash
# Microsoft Global ML Building Footprints (ODbL) for the tiles covering Duhallow; fills in houses OpenStreetMap lacks.
cd "$(dirname "$0")/../data/raw/ms"; B=https://minedbuildings.z5.web.core.windows.net/global-buildings
curl -sS -m 60 -o links.csv $B/dataset-links.csv
for q in 031312010 031312011 031312012 031312013; do u=$(grep "^Ireland,$q," links.csv | cut -d, -f3); curl -sS -m 90 -o $q.csv.gz -w "$q %{http_code} %{size_download}\n" "$u" & done; wait
