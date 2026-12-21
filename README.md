# Dhaka Transport Network

Interactive dashboard of the transport network of Dhaka North (DNCC) and Dhaka South (DSCC) City Corporations: road types, metro rail, BRTA bus routes, CNG and rickshaw stands, rail and boat ghats, and published traffic congestion points.

Live site: https://ahasan722.github.io/Dhaka_Transport_Network/

This is an independent learning project and not an official product of any agency.

## Views

| View | What it shows |
|---|---|
| Overview | Thana map and ranking for road density, bus routes, water and main roads; length of each network; share of road length by class; water and parks; terminals and stations |
| Commute time | Uttara North to Motijheel by metro (38 min) and by road (105 min), animated; trip shares by mode; metro first and last trains |
| Terminals and hubs | Airports, the four main bus terminals, railway stations, launch terminal, metro stations |
| Road types | Every mapped road coloured by class, with km per class for each corporation, flyovers and bridges |
| Metro rail | MRT Line 6 with all 16 open stations, Kamalapur and MRT Line 5 under construction, and the BRTA bus routes within 400 m of each station |
| Bus routes | 111 BRTA city routes drawn along main roads, road segments weighted by the number of routes, route search |
| CNG and rickshaw stands | Stands mapped in OpenStreetMap, by vehicle type |
| Rail and boats | Railway lines and stations, level crossings, boat ghats and launch terminals |
| Traffic jam | Peak-hour volume at 20 intersections (JICA DHUTS), congestion spread scores for central Dhaka (VEHITS 2025), level crossings, optional live TomTom traffic |

## Data sources

| Layer | Source | Licence / note |
|---|---|---|
| Roads, metro, rail, stands, ghats, water | OpenStreetMap contributors, Geofabrik Bangladesh extract | ODbL |
| City corporation outlines | geoBoundaries ADM3 thana polygons (BBS / OCHA), 20 thanas joined for DNCC and 21 for DSCC | CC BY 4.0, outlines approximate |
| Bus routes and stoppages | BRTA Dhaka Metro bus fare chart, effective 22 September 2026, transcribed in [dhaka-transit-navigator](https://github.com/gnShawon-git/dhaka-transit-navigator) | Path between stoppages is routed, approximate |
| Intersection traffic volume | JICA, Dhaka Urban Transport Network Development Study (DHUTS), final report, table 23.2-1 | Report of 2010 |
| Commute time and trip shares | Dhaka Tribune (metro run time), The Business Standard (road time from MRT Line 6 project documents), JICA 2009 via DTCA (trip shares) | Figures as reported |
| Congestion spread scores | Sarker, Sakib and Nower (2025), VEHITS 2025, doi:10.5220/0013296200003941 | Google Maps traffic snapshots, Jan to Mar 2024 |

## Repository layout

```
pipeline/
  fetch_osm.sh        cut the Dhaka window from the Bangladesh OSM extract (needs osmium-tool)
  build_layers.py     build every map layer and the summary numbers
  sources/            thana polygons, BRTA routes, intersection tables
web/
  src/                React + MapLibre GL + D3 application
  public/data/        generated layers (GeoJSON / JSON)
  public/glyphs/      map label font (Barlow Semi Condensed)
notebook/
  dhaka_metro_vs_road_gif.ipynb   builds the metro and road GIF from the published layers
  linkedin_post.md
.github/workflows/
  fetch-osm.yml       runs fetch_osm.sh and stores the extract on the osm-raw branch
  deploy.yml          builds web/ and publishes it to GitHub Pages
```

## Rebuild the data

```bash
pip install osmium shapely pyproj networkx scipy numpy
git fetch origin osm-raw && git show origin/osm-raw:dhaka.osm.pbf > raw/dhaka.osm.pbf
python pipeline/build_layers.py
```

## Run locally

```bash
cd web
npm install
npm run dev
```

## Live traffic

The Traffic jam view can overlay live TomTom traffic flow. Put a TomTom Traffic API key in `web/src/config.js` and restrict the key to the site domain in the TomTom dashboard.

## Method notes

- Road length is measured along mapped centre lines inside each outline, in UTM zone 46N. A divided road counts once per carriageway.
- BRTA lists stoppages, not the path. Each route is drawn as the shortest path along main roads between consecutive stoppages. For 8 in 10 routes the drawn length is between 85% and 128% of the BRTA distance.
- Counts of stands, ghats, crossings and bus stations reflect what is mapped in OpenStreetMap.

Abid Hasan, 2026
