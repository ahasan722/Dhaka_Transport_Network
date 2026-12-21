"""Build the dashboard layers from the OSM extract and the source tables.

Inputs
  raw/dhaka.osm.pbf                         OpenStreetMap extract (pipeline/fetch_osm.sh)
  pipeline/sources/dhaka_thanas.geojson     thana polygons, tagged DNCC / DSCC
  pipeline/sources/brta_metro_routes.json   BRTA Dhaka Metro routes and stoppages
  pipeline/sources/dhuts_intersections.csv  JICA DHUTS peak-hour counts
  pipeline/sources/vehits2025_bottlenecks.csv

Output: web/public/data/*.json

Run from the repository root:  python pipeline/build_layers.py [path/to/dhaka.osm.pbf]
"""
import csv
import warnings
import json
import math
import pathlib
import sys
import unicodedata
from collections import Counter, defaultdict

import networkx as nx
import numpy as np
import osmium
import shapely.wkb as wkblib
from pyproj import Transformer
from scipy.spatial import cKDTree
from shapely.geometry import LineString, MultiLineString, Point, mapping, shape
from shapely.ops import linemerge, transform, unary_union

warnings.filterwarnings("ignore", category=DeprecationWarning)
ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "pipeline" / "sources"
OUT = ROOT / "web" / "public" / "data"
PBF = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "raw" / "dhaka.osm.pbf")

to_m = Transformer.from_crs(4326, 32646, always_xy=True).transform   # UTM 46N
to_ll = Transformer.from_crs(32646, 4326, always_xy=True).transform

ROAD_CLASS = {
    "motorway": "expressway", "motorway_link": "expressway",
    "trunk": "trunk", "trunk_link": "trunk",
    "primary": "primary", "primary_link": "primary",
    "secondary": "secondary", "secondary_link": "secondary",
    "tertiary": "tertiary", "tertiary_link": "tertiary",
    "unclassified": "local", "residential": "local", "living_street": "local",
}
MAJOR = ("expressway", "trunk", "primary", "secondary", "tertiary")
RAIL = {"rail", "subway", "construction", "proposed"}


def tags(t):
    return {k.k: k.v for k in t}


BN_NAMES = {"গেণ্ডারিয়া": "Gendaria", "শ্যামপুর বড়ইতলা": "Shyampur Baraitala"}


def name_of(t):
    n = t.get("name:en") or t.get("name")
    if n is None:
        return None
    key = unicodedata.normalize("NFC", n)
    for bn, en in BN_NAMES.items():
        if unicodedata.normalize("NFC", bn) == key:
            return en
    return n


# ---------------------------------------------------------------- read OSM
class Reader(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.roads, self.rails, self.points, self.rels = [], [], [], []
        self.areas, self.waterways, self.runways = [], [], []
        self.fab = osmium.geom.WKBFactory()

    @staticmethod
    def wanted(t):
        return (t.get("railway") in ("station", "halt", "level_crossing") or t.get("station") == "subway"
                or t.get("highway") in ("bus_stop", "traffic_signals")
                or t.get("amenity") in ("bus_station", "taxi", "ferry_terminal")
                or t.get("place") in ("suburb", "quarter", "neighbourhood", "town"))

    def node(self, n):
        t = tags(n.tags)
        if t and self.wanted(t):
            self.points.append((n.location.lon, n.location.lat, t))

    def way(self, w):
        t = tags(w.tags)
        try:
            co = [(n.ref, n.lon, n.lat) for n in w.nodes]
        except osmium.InvalidLocationError:
            return
        if len(co) < 2:
            return
        hw = t.get("highway")
        if hw in ROAD_CLASS or hw in ("construction", "busway"):
            self.roads.append((w.id, t, co))
        elif t.get("railway") in RAIL:
            self.rails.append((w.id, t, co))
        elif t.get("waterway") in ("river", "canal"):
            self.waterways.append(co)
        elif t.get("aeroway") == "runway":
            self.runways.append(co)
        elif self.wanted(t):
            self.points.append((sum(c[1] for c in co) / len(co), sum(c[2] for c in co) / len(co), t))

    def relation(self, r):
        t = tags(r.tags)
        if t.get("type") == "route" and t.get("route") == "subway":
            self.rels.append((t, [m.ref for m in r.members if m.type == "w"]))

    def area(self, a):
        t = tags(a.tags)
        kind = ("water" if t.get("natural") == "water" else
                "park" if t.get("leisure") == "park" else
                "airport" if t.get("aeroway") == "aerodrome" else None)
        if kind:
            try:
                self.areas.append((kind, name_of(t), wkblib.loads(self.fab.create_multipolygon(a), hex=True)))
            except Exception:
                pass


def rnd(geom, nd=5):
    def f(c):
        if isinstance(c[0], (int, float)):
            return [round(c[0], nd), round(c[1], nd)]
        return [f(x) for x in c]
    g = mapping(geom)
    return {"type": g["type"], "coordinates": f(g["coordinates"])}


def fc(features):
    return {"type": "FeatureCollection", "features": features}


def write(name, obj):
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / name
    p.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))
    print(f"  {name}: {p.stat().st_size / 1024:.0f} KB")


def km(m):
    return round(m / 1000, 1)


def main():
    rd = Reader()
    rd.apply_file(PBF, locations=True)
    print("osm:", len(rd.roads), "roads,", len(rd.points), "points")

    # ------------------------------------------------------ city corporations
    th = json.loads((SRC / "dhaka_thanas.geojson").read_text())
    corp_m, thanas = {}, []
    for code in ("DNCC", "DSCC"):
        polys = [transform(to_m, shape(f["geometry"]).buffer(0)) for f in th["features"]
                 if f["properties"]["corporation"] == code]
        corp_m[code] = unary_union(polys).buffer(30).buffer(-30)
    for f in th["features"]:
        thanas.append({"type": "Feature", "properties": f["properties"], "geometry": rnd(shape(f["geometry"]))})
    city_m = unary_union(list(corp_m.values()))
    window_m = city_m.buffer(1500)
    area_km2 = {c: round(g.area / 1e6, 1) for c, g in corp_m.items()}
    write("boundaries.json", fc(
        [{"type": "Feature", "properties": {"corp": c, "area_km2": area_km2[c]},
          "geometry": rnd(transform(to_ll, g))} for c, g in corp_m.items()]))
    write("thanas.json", fc(thanas))

    def corp_of(x, y):
        p = Point(to_m(x, y))
        for c, g in corp_m.items():
            if g.contains(p):
                return c
        return None

    # ------------------------------------------------------------------ roads
    stats = {c: defaultdict(float) for c in corp_m}
    extra = {c: defaultdict(float) for c in corp_m}
    major, local = [], []
    for wid, t, co in rd.roads:
        hw = t["highway"]
        cls = ROAD_CLASS.get(hw)
        building = hw == "construction"
        if building:
            cls = ROAD_CLASS.get(t.get("construction", ""), None)
            if cls is None:
                continue
        if cls is None:      # busway
            continue
        line = LineString([to_m(c[1], c[2]) for c in co])
        if not line.intersects(window_m):
            continue
        elevated = t.get("bridge") not in (None, "no")
        props = {"c": cls}
        nm = name_of(t)
        if nm and cls != "local" and all(ord(ch) < 0x250 for ch in nm):
            props["n"] = nm
        if elevated:
            props["e"] = 1
        if building:
            props["u"] = 1
        inside = False
        for code, poly in corp_m.items():
            part = line.intersection(poly)
            if part.length > 0:
                inside = True
                if not building:
                    stats[code][cls] += part.length
                    if elevated:
                        extra[code]["elevated"] += part.length
                    if t.get("oneway") == "yes":
                        extra[code]["oneway"] += part.length
        clipped = line.intersection(window_m)
        if clipped.is_empty:
            continue
        props["k"] = 1 if inside else 0
        geom = transform(to_ll, clipped.simplify(2.5 if cls == "local" else 1.5))
        (local if cls == "local" else major).append({"type": "Feature", "properties": props, "geometry": rnd(geom)})
    write("roads_major.json", fc(major))
    write("roads_local.json", fc(local))

    # ------------------------------------------------- bus network from BRTA
    G = nx.Graph()
    cost = {"trunk": 1.0, "primary": 1.0, "secondary": 1.15, "tertiary": 1.5, "local": 3.5}
    npos = {}
    for wid, t, co in rd.roads:
        cls = ROAD_CLASS.get(t["highway"])
        if cls is None or cls == "expressway":
            continue
        for (a, ax, ay), (b, bx, by) in zip(co, co[1:]):
            pa, pb = to_m(ax, ay), to_m(bx, by)
            d = math.dist(pa, pb)
            npos[a], npos[b] = pa, pb
            w = d * cost[cls]
            if not G.has_edge(a, b) or G[a][b]["w"] > w:
                G.add_edge(a, b, w=w, d=d, cls=cls)
    big = max(nx.connected_components(G), key=len)
    main_nodes = [n for n in big if any(G[n][m]["cls"] in ("trunk", "primary", "secondary", "tertiary") for m in G[n])]
    tree = cKDTree(np.array([npos[n] for n in main_nodes]))

    brta = json.loads((SRC / "brta_metro_routes.json").read_text())
    lon0, lat0, lon1, lat1 = transform(to_ll, window_m.buffer(2500)).bounds
    snap, stop_out = {}, {}
    for sid, s in brta["stops"].items():
        if lon0 < s["lon"] < lon1 and lat0 < s["lat"] < lat1:
            d, i = tree.query(to_m(s["lon"], s["lat"]))
            if d < 600:
                snap[sid] = main_nodes[i]
                stop_out[sid] = {"n": s["name"], "bn": s["name_bn"], "p": [round(s["lon"], 5), round(s["lat"], 5)],
                                 "corp": corp_of(s["lon"], s["lat"]), "r": 0}
    edge_routes = defaultdict(set)
    routes, checks = [], []
    for r in brta["routes"]:
        seq = r["stops"]
        runs, cur = [], []
        for sid, skm in seq:           # keep the longest run of stoppages inside the map window
            if sid in snap:
                cur.append((sid, skm))
            else:
                runs.append(cur)
                cur = []
        runs.append(cur)
        run = max(runs, key=len)
        if len(run) < 2:
            continue
        path, legs = [snap[run[0][0]]], []
        for (a, akm), (b, bkm) in zip(run, run[1:]):
            try:
                seg = nx.shortest_path(G, snap[a], snap[b], weight="w")
            except nx.NetworkXNoPath:
                seg = [snap[a], snap[b]]
            dist = sum(math.dist(npos[u], npos[v]) for u, v in zip(seg, seg[1:]))
            if akm is not None and bkm is not None and bkm > akm:
                legs.append((dist / 1000, bkm - akm))
            path += seg[1:]
        for u, v in zip(path, path[1:]):
            edge_routes[(min(u, v), max(u, v))].add(r["code"])
        line = LineString([npos[n] for n in path])
        if legs:
            checks.append((r["code"], sum(l[0] for l in legs), sum(l[1] for l in legs)))
        for sid, _ in run:
            stop_out[sid]["r"] += 1
        routes.append({
            "code": r["code"], "from": r["from"], "to": r["to"], "km": r["km"],
            "stops": [sid for sid, _ in seq], "shown": [run[0][0], run[-1][0]],
            "partial": len(run) < len(seq), "map_km": km(line.length),
            "line": rnd(transform(to_ll, line.simplify(3)))["coordinates"],
        })
    names = {sid: s["name"] for sid, s in brta["stops"].items()}
    write("bus_routes.json", {"stops": {k: v for k, v in stop_out.items() if v["r"]},
                              "names": names, "routes": routes})
    ratio = sorted(a / b for _, a, b in checks if b > 0)
    print(f"  bus check: {len(routes)} routes drawn, routed/BRTA km ratio median "
          f"{ratio[len(ratio)//2]:.2f}, p10 {ratio[len(ratio)//10]:.2f}, p90 {ratio[9*len(ratio)//10]:.2f}")

    by_n = defaultdict(list)
    bus_km = {c: 0.0 for c in corp_m}
    for (u, v), codes in edge_routes.items():
        seg = LineString([npos[u], npos[v]])
        by_n[len(codes)].append(seg)
        for c, poly in corp_m.items():
            if poly.contains(seg):
                bus_km[c] += seg.length
    corridors = []
    for n, segs in sorted(by_n.items()):
        merged = linemerge(MultiLineString(segs))
        corridors.append({"type": "Feature", "properties": {"n": n},
                          "geometry": rnd(transform(to_ll, merged.simplify(2)))})
    write("bus_corridors.json", fc(corridors))

    # ------------------------------------------------------------------ metro
    way_geom = {wid: co for wid, t, co in rd.rails}
    line6 = next(m for t, m in rd.rels if t.get("ref") == "6" and "উত্তরা উত্তর" in (t.get("from") or ""))
    l6 = linemerge(MultiLineString([[to_m(c[1], c[2]) for c in way_geom[w]] for w in line6 if w in way_geom]))
    if l6.geom_type != "LineString":
        l6 = max(l6.geoms, key=lambda g: g.length)
    stations, seen = [], set()
    for x, y, t in rd.points:
        if t.get("station") == "subway" and name_of(t) and t.get("network") == "Dhaka Metro":
            nm = name_of(t).replace("Sarawni", "Sarani")
            if nm in seen:
                continue
            seen.add(nm)
            ch = l6.project(Point(to_m(x, y)))
            stations.append({"name": nm, "bn": t.get("name:bn") or t.get("name"), "p": [round(x, 5), round(y, 5)],
                             "open": t.get("railway") == "station", "ch": ch, "corp": corp_of(x, y)})
    north = next(s for s in stations if s["name"] == "Uttara North")
    if north["ch"] > l6.length / 2:
        for s in stations:
            s["ch"] = l6.length - s["ch"]
    stations.sort(key=lambda s: (not s["open"], s["ch"]))
    for i, s in enumerate(stations):
        s["no"] = i + 1
        s["km"] = round(s["ch"] / 1000, 2) if s["open"] else None
        del s["ch"]
    metro_lines = [{"type": "Feature", "properties": {"line": "MRT Line 6", "status": "open"},
                    "geometry": rnd(transform(to_ll, l6.simplify(1)))}]
    for wid, t, co in rd.rails:
        if t.get("railway") == "construction" and t.get("construction") == "subway":
            metro_lines.append({"type": "Feature",
                                "properties": {"line": name_of(t) or "Metro", "status": "construction"},
                                "geometry": rnd(LineString([(c[1], c[2]) for c in co]))})
    open_st = [s for s in stations if s["open"]]
    write("metro.json", {"lines": fc(metro_lines), "stations": stations,
                         "length_km": round(open_st[-1]["km"] - open_st[0]["km"], 1)})

    # ----------------------------------------------------- rail, points, jam
    rail = [{"type": "Feature", "properties": {},
             "geometry": rnd(transform(to_ll, LineString([to_m(c[1], c[2]) for c in co]).intersection(window_m).simplify(2)))}
            for wid, t, co in rd.rails if t.get("railway") == "rail" and t.get("service") is None
            and LineString([to_m(c[1], c[2]) for c in co]).intersects(window_m)]
    write("rail.json", fc(rail))

    def collect(test, label, dedupe_m=0, keep=None):
        out, pts = [], []
        for x, y, t in rd.points:
            if not test(t):
                continue
            c = corp_of(x, y)
            if c is None:
                continue
            p = to_m(x, y)
            if dedupe_m and any(math.dist(p, q) < dedupe_m for q in pts):
                continue
            pts.append(p)
            pr = {"t": label, "corp": c}
            if name_of(t):
                pr["n"] = name_of(t)
            if keep:
                pr.update(keep(t))
            out.append({"type": "Feature", "properties": pr,
                        "geometry": {"type": "Point", "coordinates": [round(x, 5), round(y, 5)]}})
        return out

    vehicle = {"auto_rickshaw": "CNG auto-rickshaw", "cycle_rickshaw": "Cycle rickshaw", "motorcycle": "Motorcycle"}
    pts = {
        "rail_station": collect(lambda t: t.get("railway") in ("station", "halt") and t.get("station") != "subway"
                                and "Hotel" not in (name_of(t) or "") and "Depot" not in (name_of(t) or "")
                                and "Metro" not in (name_of(t) or ""), "rail_station", 400),
        "level_crossing": collect(lambda t: t.get("railway") == "level_crossing", "level_crossing", 15),
        "signal": collect(lambda t: t.get("highway") == "traffic_signals", "signal", 40),
        "bus_stop": collect(lambda t: t.get("highway") == "bus_stop", "bus_stop", 25),
        "bus_station": collect(lambda t: t.get("amenity") == "bus_station", "bus_station", 60),
        "stand": collect(lambda t: t.get("amenity") == "taxi" and "Repair" not in (name_of(t) or ""), "stand", 0,
                         lambda t: {"v": vehicle.get(t.get("taxi_vehicle"), "Not specified")}),
        "ghat": collect(lambda t: t.get("amenity") == "ferry_terminal", "ghat", 40),
    }
    for k, v in pts.items():
        write(f"pt_{k}.json", fc(v))

    places = []
    for x, y, t in rd.points:
        if t.get("place") in ("suburb", "town") and name_of(t) and corp_of(x, y):
            nm = name_of(t)
            if all(ord(ch) < 128 for ch in nm):
                places.append({"type": "Feature", "properties": {"n": nm},
                               "geometry": {"type": "Point", "coordinates": [round(x, 5), round(y, 5)]}})
    write("places.json", fc(places))

    def table(fn):
        return list(csv.DictReader((SRC / fn).open()))

    dhuts = [{"no": r["no"], "name": r["intersection"], "am": int(r["am_pcu_hr"]), "pm": int(r["pm_pcu_hr"]),
              "p": [float(r["lon"]), float(r["lat"])], "corp": corp_of(float(r["lon"]), float(r["lat"]))}
             for r in table("dhuts_intersections.csv")]
    veh = [{"name": r["intersection"], "cost": float(r["propagation_cost"]), "bottleneck": r["bottleneck"] == "1",
            "p": [float(r["lon"]), float(r["lat"])]} for r in table("vehits2025_bottlenecks.csv")]
    write("jam.json", {"dhuts": dhuts, "vehits": veh})

    # ---------------------------------------------------------------- context
    water = [g for k, n, g in rd.areas if k == "water"]
    wm = unary_union([transform(to_m, g).buffer(0) for g in water if g.is_valid or True]).intersection(window_m.buffer(600))
    wm = unary_union([p for p in getattr(wm, "geoms", [wm]) if p.area > 6000]).simplify(6)
    rivers = unary_union([LineString([to_m(c[1], c[2]) for c in co]) for co in rd.waterways]).intersection(window_m.buffer(600)).simplify(6)
    parks = unary_union([transform(to_m, g).buffer(0) for k, n, g in rd.areas if k == "park"]).intersection(city_m)
    parks = unary_union([p for p in getattr(parks, "geoms", [parks]) if p.area > 15000]).simplify(5)
    airport = unary_union([transform(to_m, g).buffer(0) for k, n, g in rd.areas if k == "airport"]).simplify(8)
    runways = MultiLineString([[(c[1], c[2]) for c in co] for co in rd.runways])
    write("context.json", fc([
        {"type": "Feature", "properties": {"t": "water"}, "geometry": rnd(transform(to_ll, wm))},
        {"type": "Feature", "properties": {"t": "river"}, "geometry": rnd(transform(to_ll, rivers))},
        {"type": "Feature", "properties": {"t": "park"}, "geometry": rnd(transform(to_ll, parks))},
        {"type": "Feature", "properties": {"t": "airport"}, "geometry": rnd(transform(to_ll, airport))},
        {"type": "Feature", "properties": {"t": "runway"}, "geometry": rnd(runways)},
    ]))

    # ------------------------------------------------- land cover and hubs
    water_all = unary_union([transform(to_m, g).buffer(0) for k, n, g in rd.areas if k == "water"])
    park_all = unary_union([transform(to_m, g).buffer(0) for k, n, g in rd.areas if k == "park"])
    cover = {c: {"water_km2": round(water_all.intersection(g).area / 1e6, 2),
                 "park_km2": round(park_all.intersection(g).area / 1e6, 2)} for c, g in corp_m.items()}

    hubs = []

    def hub(kind, name, x, y, **more):
        c = corp_of(x, y)
        if c:
            hubs.append({"type": "Feature", "properties": {"t": kind, "n": name, "corp": c, **more},
                         "geometry": {"type": "Point", "coordinates": [round(x, 5), round(y, 5)]}})

    for k, n, g in rd.areas:
        if k == "airport" and n:
            hub("airport", n, g.centroid.x, g.centroid.y)
    terminals = {"Gabtoli Bus station": "Gabtoli Bus Terminal",
                 "Mohakhali Inter District Bus Terminal": "Mohakhali Bus Terminal",
                 "Sayedabad Bus Terminal": "Sayedabad Bus Terminal",
                 "BRTC CBS-2 Bus Terminal": "Fulbaria Bus Terminal"}
    done = set()
    for x, y, t in rd.points:
        if t.get("amenity") == "bus_station":
            for key, label in terminals.items():
                if (name_of(t) or "").startswith(key) and label not in done:
                    done.add(label)
                    hub("bus_terminal", label, x, y)
    for f in pts["rail_station"]:
        hub("rail", f["properties"]["n"], *f["geometry"]["coordinates"])
    for f in pts["ghat"]:
        if f["properties"].get("n") == "Sadar Ghat":
            hub("launch", "Sadarghat Launch Terminal", *f["geometry"]["coordinates"])
    for st in stations:
        hub("metro", st["name"], *st["p"], open=st["open"])
    write("hubs.json", fc(hubs))

    # road path between the two ends of MRT Line 6, for the travel-time comparison
    a, b = (next(s for s in stations if s["name"] == n)["p"] for n in ("Uttara North", "Motijheel"))
    na, nb = (main_nodes[tree.query(to_m(*p))[1]] for p in (a, b))
    road_path = nx.shortest_path(G, na, nb, weight="w")
    road_line = LineString([npos[n] for n in road_path])
    write("commute.json", {"road": rnd(transform(to_ll, road_line.simplify(3)))["coordinates"], "road_km": km(road_line.length),
                           "metro": rnd(transform(to_ll, l6.simplify(1)))["coordinates"] if north["p"][1] > 23.86 and
                           Point(l6.coords[0]).distance(Point(to_m(*north["p"]))) < 500
                           else rnd(transform(to_ll, LineString(list(l6.coords)[::-1]).simplify(1)))["coordinates"]})

    # ------------------------------------------------------- thana profile
    from shapely.strtree import STRtree
    th_polys = [transform(to_m, shape(f["geometry"]).buffer(0)) for f in th["features"]]
    th_tree = STRtree(th_polys)
    prof = [defaultdict(float) for _ in th_polys]
    for wid, t, co in rd.roads:
        cls = ROAD_CLASS.get(t["highway"])
        if cls is None:
            continue
        line = LineString([to_m(c[1], c[2]) for c in co])
        for i in th_tree.query(line):
            part = line.intersection(th_polys[i]).length
            if part > 0:
                prof[i]["road"] += part
                if cls != "local":
                    prof[i]["main"] += part
    route_lines = [(r["code"], LineString([to_m(*c) for c in r["line"]])) for r in routes]
    crossing_pts = [Point(to_m(*f["geometry"]["coordinates"])) for f in pts["level_crossing"]]
    stop_pts = [Point(to_m(*f["geometry"]["coordinates"])) for f in pts["bus_stop"]]
    thanas = []
    for i, f in enumerate(th["features"]):
        poly = th_polys[i]
        a = poly.area / 1e6
        c = poly.representative_point()
        lon, lat = to_ll(c.x, c.y)
        thanas.append({"type": "Feature", "id": i + 1, "geometry": rnd(shape(f["geometry"])), "properties": {
            "id": i + 1, "n": f["properties"]["thana"], "corp": f["properties"]["corporation"],
            "area": round(a, 2), "road_km": km(prof[i]["road"]), "main_km": km(prof[i]["main"]),
            "density": round(prof[i]["road"] / 1000 / a, 1),
            "main_density": round(prof[i]["main"] / 1000 / a, 2),
            "water": round(water_all.intersection(poly).area / 1e6 / a * 100, 1),
            "bus": sum(1 for _, ln in route_lines if ln.intersects(poly)),
            "crossings": sum(1 for p in crossing_pts if poly.contains(p)),
            "metro": sum(1 for s in stations if s["open"] and poly.contains(Point(to_m(*s["p"])))),
            "c": [round(lon, 5), round(lat, 5)]}})
    write("thanas.json", fc(thanas))
    rail_km = {c: km(sum(LineString([to_m(x[1], x[2]) for x in co]).intersection(g).length
                         for wid, t, co in rd.rails if t.get("railway") == "rail" and t.get("service") is None))
               for c, g in corp_m.items()}
    metro_km = {c: km(l6.intersection(g).length) for c, g in corp_m.items()}

    # ---------------------------------------------------------------- summary
    info = (ROOT / "raw" / "fileinfo.txt")
    osm_date = None
    if info.exists():
        for ln in info.read_text().splitlines():
            if "Last:" in ln:
                osm_date = ln.split("Last:")[1].strip()[:10]
    summary = {
        "osm_date": osm_date, "area_km2": area_km2, "cover": cover, "rail_km": rail_km, "metro_km": metro_km,
        "hubs": dict(Counter(f["properties"]["t"] for f in hubs)),
        "road_km": {c: {k: km(stats[c][k]) for k in MAJOR + ("local",)} for c in corp_m},
        "elevated_km": {c: km(extra[c]["elevated"]) for c in corp_m},
        "oneway_km": {c: km(extra[c]["oneway"]) for c in corp_m},
        "bus_corridor_km": {c: km(v) for c, v in bus_km.items()},
        "counts": {k: dict(Counter(f["properties"]["corp"] for f in v)) for k, v in pts.items()},
        "metro": {"open_stations": len(open_st), "length_km": round(open_st[-1]["km"] - open_st[0]["km"], 1)},
        "bus": {"routes_listed": len(brta["routes"]), "routes_drawn": len(routes),
                "max_routes_on_segment": max(by_n)},
    }
    write("summary.json", summary)
    print(json.dumps(summary, indent=1))


if __name__ == "__main__":
    main()
