#!/usr/bin/env bash
# Cut the Dhaka window out of the Bangladesh country extract of OpenStreetMap.
# Needs osmium-tool.  Output: raw/dhaka.osm.pbf
set -euo pipefail
BBOX="90.30,23.64,90.56,23.92"   # west,south,east,north
mkdir -p raw
for url in \
  https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf \
  https://download.openstreetmap.fr/extracts/asia/bangladesh-latest.osm.pbf \
  https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf; do
  if curl -fL --retry 4 --retry-all-errors --retry-delay 15 --connect-timeout 30 \
       -o /tmp/bangladesh.osm.pbf "$url"; then echo "source: $url"; break; fi
done
test -s /tmp/bangladesh.osm.pbf
osmium extract --bbox "$BBOX" --strategy smart -S types=multipolygon,boundary \
  --overwrite -o raw/dhaka.osm.pbf /tmp/bangladesh.osm.pbf
osmium fileinfo -e raw/dhaka.osm.pbf | grep -E "Number of|Last|Size" > raw/fileinfo.txt
cat raw/fileinfo.txt
