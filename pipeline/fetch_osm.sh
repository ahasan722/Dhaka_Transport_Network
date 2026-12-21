#!/usr/bin/env bash
# Cut the Dhaka window out of the Geofabrik Bangladesh extract of OpenStreetMap.
# Needs osmium-tool.  Output: raw/dhaka.osm.pbf
set -euo pipefail
BBOX="90.30,23.64,90.56,23.92"   # west,south,east,north
mkdir -p raw
curl -fL --retry 5 -o /tmp/bangladesh.osm.pbf https://download.geofabrik.de/asia/bangladesh-latest.osm.pbf
osmium extract --bbox "$BBOX" --strategy smart -S types=multipolygon,boundary \
  --overwrite -o raw/dhaka.osm.pbf /tmp/bangladesh.osm.pbf
osmium fileinfo -e raw/dhaka.osm.pbf | grep -E "Number of|Last|Size" > raw/fileinfo.txt
cat raw/fileinfo.txt
