"""Download the OpenStreetMap extracts used by the dashboard.

Each query is sent to the Overpass API for the Dhaka bounding box and the
response is stored gzipped under raw/.  Run:  python pipeline/fetch_osm.py
"""
import gzip
import json
import pathlib
import sys
import time
import urllib.parse
import urllib.request

BBOX = "23.64,90.30,23.92,90.56"  # south, west, north, east
OUT = pathlib.Path("raw")
ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
HEAD = "[out:json][timeout:600][maxsize:1073741824];"

ROAD = ("motorway|trunk|primary|secondary|tertiary|unclassified|residential|"
        "living_street|motorway_link|trunk_link|primary_link|secondary_link|"
        "tertiary_link|busway|construction")

QUERIES = {
    "admin_tags": f'relation["boundary"="administrative"]({BBOX});out tags;',
    "admin_city": (f'(relation["boundary"="administrative"]["name"~"City Corporation",i]({BBOX});'
                   f'relation["boundary"="administrative"]["name:en"~"City Corporation",i]({BBOX});'
                   f'relation["boundary"="administrative"]["admin_level"~"^(6|7|8)$"]({BBOX}););out geom;'),
    "admin_wards": f'relation["boundary"="administrative"]["admin_level"~"^(9|10)$"]({BBOX});out geom;',
    "roads": f'way["highway"~"^({ROAD})$"]({BBOX});out tags geom;',
    "routes": (f'relation["type"="route"]["route"~"^(bus|minibus|share_taxi|subway|light_rail|'
               f'monorail|train|ferry|trolleybus)$"]({BBOX});out geom({BBOX});'),
    "rail": (f'way["railway"~"^(rail|subway|light_rail|monorail|construction|proposed)$"]({BBOX});'
             f'out tags geom;'),
    "points": (f'(nwr["railway"~"^(station|halt|subway_entrance|level_crossing)$"]({BBOX});'
               f'nwr["station"]({BBOX});'
               f'nwr["public_transport"]({BBOX});'
               f'nwr["highway"~"^(bus_stop|traffic_signals|motorway_junction)$"]({BBOX});'
               f'nwr["amenity"~"^(bus_station|taxi|ferry_terminal)$"]({BBOX});'
               f'nwr["aeroway"~"^(aerodrome|terminal)$"]({BBOX}););out tags center;'),
    "context": (f'(nwr["natural"="water"]({BBOX});way["waterway"~"^(river|canal)$"]({BBOX});'
                f'nwr["leisure"="park"]({BBOX});way["aeroway"="runway"]({BBOX}););out tags geom;'),
    "places": f'node["place"~"^(city|town|suburb|quarter|neighbourhood)$"]({BBOX});out;',
}


def run(name, body):
    data = urllib.parse.urlencode({"data": HEAD + body}).encode()
    for attempt in range(6):
        url = ENDPOINTS[attempt % len(ENDPOINTS)]
        try:
            req = urllib.request.Request(url, data=data,
                                         headers={"User-Agent": "dhaka-transport-network/1.0"})
            with urllib.request.urlopen(req, timeout=900) as r:
                raw = r.read()
            n = len(json.loads(raw)["elements"])
            (OUT / f"{name}.json.gz").write_bytes(gzip.compress(raw, 9))
            print(f"{name}: {n} elements, {len(raw)/1e6:.1f} MB from {url}", flush=True)
            return True
        except Exception as e:  # network or rate-limit error, try next mirror
            print(f"{name}: attempt {attempt + 1} failed at {url}: {e}", flush=True)
            time.sleep(20 + 15 * attempt)
    return False


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    wanted = sys.argv[1:] or list(QUERIES)
    failed = [n for n in wanted if not run(n, QUERIES[n])]
    (OUT / "fetched.json").write_text(json.dumps(
        {"bbox": BBOX, "fetched_utc": time.strftime("%Y-%m-%dT%H:%MZ", time.gmtime()),
         "failed": failed}))
    sys.exit(1 if len(failed) == len(wanted) else 0)
