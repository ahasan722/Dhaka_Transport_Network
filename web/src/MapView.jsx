import React, { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Icon, MAP_ICONS, badgeUrl } from "./icons.jsx";
import { ROAD_CLASSES, LOCAL_COLOR, MODE, BUS_RAMP, JAM_RAMP, CORP, HUB, TRIP, METRICS, classBreaks, along, fmt } from "./theme.js";

const BASE = `${window.location.origin}${window.location.pathname.replace(/[^/]*$/, "")}`;
const url = (f) => `${BASE}data/${f}`;
const FONT = ["Barlow Semi Condensed Medium"];
const FONT_BOLD = ["Barlow Semi Condensed SemiBold"];
const OSM = "© OpenStreetMap contributors";
const empty = { type: "FeatureCollection", features: [] };
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const classMatch = (pairs, fallback) => ["match", ["get", "c"], ...pairs.flat(), fallback];
const roadWidth = classMatch(ROAD_CLASSES.map((c) => [c.id, c.width]), 0.8);
const zoomWidth = (w) => ["interpolate", ["linear"], ["zoom"], 10, ["*", w, 0.45], 13, w, 16, ["*", w, 2.8]];
const ramp = (prop, stops) => ["interpolate", ["linear"], ["get", prop], ...stops.flat()];
const greys = classMatch(
  [["expressway", "#8d949c"], ["trunk", "#9aa1a9"], ["primary", "#a7adb4"], ["secondary", "#b6bbc1"], ["tertiary", "#c6cacf"]],
  "#c6cacf"
);

// Layers shown per view (base layers are always on).
const VIEW_LAYERS = {
  overview: ["thana-fill", "thana-line", "thana-hi", "metro-thin", "hubs", "hub-label"],
  roads: ["roads-building"],
  commute: ["race-road", "metro-case", "metro-line", "metro-st", "race-dots", "race-label"],
  hubs: ["metro-thin", "rail-strong", "rail-ties", "hubs", "hub-label"],
  metro: ["metro-build", "metro-case", "metro-line", "metro-st", "metro-icon", "metro-label", "bus-stops-ctx", "trains"],
  bus: ["bus-corridors", "route-case", "route-line", "bus-stops", "bus-stop-label", "route-stops", "bus-stations", "metro-thin"],
  stands: ["stands", "stand-label"],
  rail: ["rail-strong", "rail-ties", "crossings", "rail-icon", "rail-st-label", "ghat-icon", "ghat-label", "metro-thin"],
  jam: ["live", "crossings", "jam-dhuts", "jam-vehits", "jam-label", "metro-thin"],
};
const ALL_VIEW_LAYERS = [...new Set(Object.values(VIEW_LAYERS).flat())];

const ICON_LAYERS = [
  { id: "ghat-icon", source: "ghats", image: "hub-launch", size: 0.62 },
  { id: "rail-icon", source: "railSt", image: "hub-rail", size: 0.85 },
  { id: "metro-icon", source: "metroSt", image: ["case", ["get", "open"], "hub-metro", "hub-metro-off"], size: ["interpolate", ["linear"], ["zoom"], 10, 0.55, 14, 0.9] },
  {
    id: "hubs", source: "hubs",
    image: ["case", ["all", ["==", ["get", "t"], "metro"], ["==", ["get", "open"], false]], "hub-metro-off", ["concat", "hub-", ["get", "t"]]],
    size: ["match", ["get", "t"], "airport", 1.05, "metro", 0.58, 0.85],
    sort: ["match", ["get", "t"], "airport", 3, "metro", 0, 2],
  },
];

async function addIcons(map) {
  await Promise.all(MAP_ICONS.map(async ([name, type, color]) => {
    const img = new Image(64, 64);
    img.src = badgeUrl(type, color, 64);
    await img.decode();
    if (!map.hasImage(name)) map.addImage(name, img, { pixelRatio: 2 });
  }));
  ICON_LAYERS.forEach((l) => map.addLayer({
    id: l.id, type: "symbol", source: l.source,
    layout: {
      "icon-image": l.image, "icon-size": l.size, "icon-allow-overlap": true, "icon-ignore-placement": true, visibility: "none",
      ...(l.sort ? { "symbol-sort-key": l.sort } : {}),
    },
  }, "mask"));
}

function point(p, props) {
  return { type: "Feature", properties: props, geometry: { type: "Point", coordinates: p } };
}

function buildStyle() {
  const src = (f) => ({ type: "geojson", data: url(f), attribution: OSM });
  const style = baseStyle(src);
  style.layers.forEach((l) => {
    if (ALL_VIEW_LAYERS.includes(l.id)) l.layout = { ...(l.layout || {}), visibility: "none" };
  });
  return style;
}

function baseStyle(src) {
  return {
    version: 8,
    glyphs: `${BASE}glyphs/{fontstack}/{range}.pbf`,
    sources: {
      boundaries: src("boundaries.json"),
      context: src("context.json"),
      major: src("roads_major.json"),
      local: { type: "geojson", data: empty, attribution: OSM },
      thanas: { type: "geojson", data: empty },
      rail: src("rail.json"),
      corridors: src("bus_corridors.json"),
      places: src("places.json"),
      crossings: src("pt_level_crossing.json"),
      busStations: src("pt_bus_station.json"),
      stands: src("pt_stand.json"),
      railSt: src("pt_rail_station.json"),
      ghats: src("pt_ghat.json"),
      hubs: src("hubs.json"),
      trains: { type: "geojson", data: empty },
      raceRoad: { type: "geojson", data: empty },
      raceDots: { type: "geojson", data: empty },
      metroLines: { type: "geojson", data: empty },
      metroSt: { type: "geojson", data: empty },
      busStops: { type: "geojson", data: empty },
      route: { type: "geojson", data: empty },
      routeStops: { type: "geojson", data: empty },
      dhuts: { type: "geojson", data: empty },
      vehits: { type: "geojson", data: empty },
      corpLabels: { type: "geojson", data: empty },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": "#eef0f2" } },
      { id: "city", type: "fill", source: "boundaries", paint: { "fill-color": "#ffffff" } },
      { id: "thana-fill", type: "fill", source: "thanas", paint: { "fill-color": "#ffffff", "fill-opacity": 0.92 } },
      { id: "park", type: "fill", source: "context", filter: ["==", ["get", "t"], "park"], paint: { "fill-color": "#e4efdc" } },
      { id: "airport", type: "fill", source: "context", filter: ["==", ["get", "t"], "airport"], paint: { "fill-color": "#f0f1f3" } },
      { id: "runway", type: "line", source: "context", filter: ["==", ["get", "t"], "runway"], paint: { "line-color": "#d5d8dc", "line-width": zoomWidth(5) } },
      { id: "water", type: "fill", source: "context", filter: ["==", ["get", "t"], "water"], paint: { "fill-color": "#cfe2f0" } },
      { id: "river", type: "line", source: "context", filter: ["==", ["get", "t"], "river"], paint: { "line-color": "#cfe2f0", "line-width": zoomWidth(1.2) } },
      {
        id: "roads-local", type: "line", source: "local", minzoom: 11.6,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#e3e6e9", "line-width": ["interpolate", ["linear"], ["zoom"], 11.6, 0.3, 14, 1, 17, 4] },
      },
      {
        id: "roads-major", type: "line", source: "major", filter: ["!=", ["get", "u"], 1],
        layout: { "line-cap": "round", "line-join": "round", "line-sort-key": classMatch(ROAD_CLASSES.map((c, i) => [c.id, 5 - i]), 0) },
        paint: { "line-color": greys, "line-width": zoomWidth(roadWidth) },
      },
      {
        id: "roads-building", type: "line", source: "major", filter: ["==", ["get", "u"], 1],
        paint: { "line-color": "#6b7280", "line-width": zoomWidth(1.4), "line-dasharray": [2, 2] },
      },
      { id: "thana-line", type: "line", source: "thanas", paint: { "line-color": "#ffffff", "line-width": 1.2 } },
      {
        id: "thana-hi", type: "line", source: "thanas",
        paint: { "line-color": "#111111", "line-width": ["case", ["boolean", ["feature-state", "on"], false], 2.6, 0] },
      },
      { id: "rail-base", type: "line", source: "rail", paint: { "line-color": "#b3b8be", "line-width": 1 } },
      { id: "rail-strong", type: "line", source: "rail", paint: { "line-color": MODE.rail, "line-width": zoomWidth(1.8) } },
      { id: "rail-ties", type: "line", source: "rail", paint: { "line-color": "#ffffff", "line-width": zoomWidth(0.9), "line-dasharray": [4, 4] } },
      {
        id: "live", type: "raster", source: "live",
        paint: { "raster-opacity": 0.9 },
      },
      {
        id: "bus-corridors", type: "line", source: "corridors",
        layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] },
        paint: {
          "line-color": ramp("n", BUS_RAMP),
          "line-width": ["interpolate", ["linear"], ["zoom"], 10, ["interpolate", ["linear"], ["get", "n"], 1, 0.7, 35, 4.5], 14, ["interpolate", ["linear"], ["get", "n"], 1, 1.6, 35, 12]],
        },
      },
      { id: "metro-thin", type: "line", source: "metroLines", filter: ["==", ["get", "status"], "open"], paint: { "line-color": MODE.metro, "line-width": 1.6, "line-opacity": 0.75 } },
      { id: "metro-build", type: "line", source: "metroLines", filter: ["==", ["get", "status"], "construction"], paint: { "line-color": MODE.metro, "line-width": 2.5, "line-dasharray": [1.5, 1.5] } },
      { id: "metro-case", type: "line", source: "metroLines", filter: ["==", ["get", "status"], "open"], layout: { "line-cap": "round" }, paint: { "line-color": "#ffffff", "line-width": zoomWidth(7) } },
      { id: "metro-line", type: "line", source: "metroLines", filter: ["==", ["get", "status"], "open"], layout: { "line-cap": "round" }, paint: { "line-color": MODE.metro, "line-width": zoomWidth(4) } },
      { id: "route-case", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#ffffff", "line-width": 7 } },
      { id: "route-line", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#111111", "line-width": 3.2 } },
      { id: "crossings", type: "circle", source: "crossings", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 1.6, 15, 4.5], "circle-color": "#ffffff", "circle-stroke-color": MODE.rail, "circle-stroke-width": 1.2 } },
      { id: "bus-stations", type: "circle", source: "busStations", paint: { "circle-radius": 3, "circle-color": "#ffffff", "circle-stroke-color": MODE.bus, "circle-stroke-width": 1.2 } },
      {
        id: "bus-stops-ctx", type: "circle", source: "busStops",
        paint: { "circle-radius": 2.6, "circle-color": MODE.bus, "circle-opacity": 0.55 },
      },
      {
        id: "bus-stops", type: "circle", source: "busStops",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "r"], 1, 3, 43, 8],
          "circle-color": "#ffffff", "circle-stroke-color": "#08306b", "circle-stroke-width": 1.5,
        },
      },
      { id: "route-stops", type: "circle", source: "routeStops", paint: { "circle-radius": 4.5, "circle-color": "#ffffff", "circle-stroke-color": "#111111", "circle-stroke-width": 2 } },
      {
        id: "stands", type: "circle", source: "stands",
        paint: {
          "circle-radius": 6,
          "circle-color": ["match", ["get", "v"], "CNG auto-rickshaw", MODE.stand, "Cycle rickshaw", "#E69F00", "Motorcycle", "#CC79A7", "#8d949c"],
          "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.5,
        },
      },
      {
        id: "jam-dhuts", type: "circle", source: "dhuts",
        layout: { "circle-sort-key": ["-", 0, ["get", "peak"]] },
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["interpolate", ["linear"], ["get", "peak"], 3500, 4, 10700, 12], 14, ["interpolate", ["linear"], ["get", "peak"], 3500, 9, 10700, 26]],
          "circle-color": ramp("peak", JAM_RAMP), "circle-opacity": 0.85,
          "circle-stroke-color": ["case", ["boolean", ["feature-state", "on"], false], "#111111", "#ffffff"],
          "circle-stroke-width": ["case", ["boolean", ["feature-state", "on"], false], 2.5, 1.2],
        },
      },
      {
        id: "jam-vehits", type: "circle", source: "vehits",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["get", "cost"], 18, 9, 76, 22],
          "circle-color": "rgba(0,0,0,0)",
          "circle-stroke-color": ["case", ["get", "bottleneck"], "#111111", "#7b828a"],
          "circle-stroke-width": ["case", ["get", "bottleneck"], 2.4, 1.4],
        },
      },
      { id: "metro-st", type: "circle", source: "metroSt", paint: { "circle-radius": ["case", ["boolean", ["feature-state", "on"], false], 15, 5.5], "circle-color": "#ffffff", "circle-stroke-color": ["case", ["get", "open"], MODE.metro, "#8d949c"], "circle-stroke-width": 2.6 } },
      { id: "race-road", type: "line", source: "raceRoad", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": MODE.bus, "line-width": zoomWidth(3), "line-offset": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 9] } },
      { id: "trains", type: "circle", source: "trains", paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 4, 14, 8], "circle-color": "#111111", "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.6 } },
      {
        id: "race-dots", type: "circle", source: "raceDots",
        paint: { "circle-radius": 9, "circle-color": ["match", ["get", "m"], "metro", MODE.metro, MODE.bus], "circle-stroke-color": "#ffffff", "circle-stroke-width": 2.5 },
      },
      { id: "mask", type: "fill", source: "boundaries", filter: ["==", ["get", "corp"], "none"], paint: { "fill-color": "#ffffff", "fill-opacity": 0.8 } },
      { id: "city-line", type: "line", source: "boundaries", paint: { "line-color": "#4b5563", "line-width": 1.3, "line-dasharray": [3, 2] } },
      {
        id: "road-label", type: "symbol", source: "major", minzoom: 13,
        filter: ["all", ["has", "n"], ["in", ["get", "c"], ["literal", ["expressway", "trunk", "primary", "secondary"]]]],
        layout: { "symbol-placement": "line", "text-field": ["get", "n"], "text-font": FONT, "text-size": 11.5, "symbol-spacing": 420 },
        paint: { "text-color": "#59616b", "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
      },
      {
        id: "place-label", type: "symbol", source: "places", minzoom: 11.3,
        layout: { "text-field": ["get", "n"], "text-font": FONT, "text-size": ["interpolate", ["linear"], ["zoom"], 11.3, 11, 15, 14], "text-padding": 6 },
        paint: { "text-color": "#6b7280", "text-halo-color": "#ffffff", "text-halo-width": 1.3 },
      },
      {
        id: "corp-label", type: "symbol", source: "corpLabels", maxzoom: 11.3,
        layout: { "text-field": ["get", "n"], "text-font": FONT_BOLD, "text-size": 14 },
        paint: { "text-color": "#374151", "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
      },
      ...[
        ["stand-label", "stands", 13, 0.9],
        ["ghat-label", "ghats", 11.5, 0.9],
        ["rail-st-label", "railSt", 10, 1.3],
        ["bus-stop-label", "busStops", 12.2, 0.9],
        ["jam-label", "dhuts", 11, 1.2],
        ["hub-label", "hubs", 9, 1.35],
        ["race-label", "raceDots", 9, 1.2],
      ].map(([id, source, minzoom, off]) => ({
        id, type: "symbol", source, minzoom,
        layout: {
          "text-field": ["coalesce", ["get", "n"], ""], "text-font": FONT_BOLD, "text-size": 12,
          "text-variable-anchor": ["left", "right", "top", "bottom"], "text-radial-offset": off, "text-justify": "auto",
          ...(id === "bus-stop-label" ? { "symbol-sort-key": ["-", 0, ["get", "r"]] } : {}),
          ...(id === "race-label" ? { "text-allow-overlap": true, "text-size": 13.5 } : {}),
        },
        paint: { "text-color": "#1f2937", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
      })),
      {
        id: "metro-label", type: "symbol", source: "metroSt",
        layout: {
          "text-field": ["get", "n"], "text-font": FONT_BOLD, "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 14, 14],
          "text-variable-anchor": ["left", "right"], "text-radial-offset": 1.15, "text-justify": "auto",
        },
        paint: { "text-color": ["case", ["get", "open"], "#1f2937", "#6b7280"], "text-halo-color": "#ffffff", "text-halo-width": 1.6 },
      },
    ],
  };
}

const TIP_LAYERS = {
  "thana-fill": (p) => [`${p.n} thana`, `${fmt(p.density, 1)} km of road per km², ${p.bus} bus routes, ${fmt(p.water, 1)}% water`],
  hubs: (p) => [p.n, HUB[p.t]?.label + (p.t === "metro" && !p.open ? ", under construction" : "")],
  trains: () => ["Metro train", "Shown from the timetable run time, not live"],
  "metro-st": (p) => [p.n, p.open ? `Station ${p.no} of MRT Line 6` : "Under construction"],
  "bus-stops": (p) => [p.n, `${p.r} BRTA routes stop here`],
  "route-stops": (p) => [p.n, ""],
  "bus-stations": (p) => [p.n || "Bus station or counter", "Bus station in OpenStreetMap"],
  stands: (p) => [p.n || "Stand", p.v],
  "ghat-icon": (p) => [p.n || "Boat ghat", "Boat ghat or launch terminal"],
  "rail-icon": (p) => [p.n, "Railway station"],
  "metro-icon": (p) => [p.n, p.open ? `Station ${p.no} of MRT Line 6` : "Under construction"],
  crossings: () => ["Level crossing", "Road crosses the railway at grade"],
  "jam-dhuts": (p) => [p.n, `${fmt(p.am)} pcu/hr morning, ${fmt(p.pm)} evening (DHUTS, 2010 report)`],
  "jam-vehits": (p) => [p.n, `Congestion spread score ${p.cost}${p.bottleneck ? ", bottleneck" : ""}`],
  "bus-corridors": (p) => [`${p.n} bus ${p.n === 1 ? "route" : "routes"}`, "BRTA routes drawn along this road"],
  "roads-major": (p) => [p.n || "Unnamed road", (ROAD_CLASSES.find((c) => c.id === p.c)?.label || "") + (p.e ? ", flyover or bridge" : "")],
};

export default function MapView({ view, corp, sel, select, focus, data, race, tomtomKey }) {
  const el = useRef(null);
  const mapRef = useRef(null);
  const bounds = useRef({});
  const [ready, setReady] = useState(false);
  const [painted, setPainted] = useState(false);
  const selectRef = useRef(select);
  selectRef.current = select;

  useEffect(() => {
    const style = buildStyle();
    if (tomtomKey) {
      style.sources.live = {
        type: "raster", tileSize: 256, attribution: "Traffic © TomTom",
        tiles: [`https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${tomtomKey}`],
      };
    } else {
      style.layers = style.layers.filter((l) => l.id !== "live");
    }
    const map = new maplibregl.Map({
      container: el.current, style, center: [90.405, 23.78], zoom: 10.7, minZoom: 9.5, maxZoom: 17.5,
      maxBounds: [[90.05, 23.5], [90.8, 24.05]], attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 110 }), "bottom-right");
    mapRef.current = map;

    const tip = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "tip", offset: 10, maxWidth: "260px" });
    const ids = Object.keys(TIP_LAYERS);
    const hit = (e) => {
      const live = ids.filter((id) => map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none");
      const pad = 4;
      const f = map.queryRenderedFeatures([[e.point.x - pad, e.point.y - pad], [e.point.x + pad, e.point.y + pad]], { layers: live });
      const order = (x) => (x.layer.id === "thana-fill" ? 99 : ids.indexOf(x.layer.id));
      return f.sort((a, b) => order(a) - order(b))[0];
    };
    map.on("mousemove", (e) => {
      const f = hit(e);
      map.getCanvas().style.cursor = f && f.layer.type !== "line" ? "pointer" : "";
      if (!f) return tip.remove();
      const [title, sub] = TIP_LAYERS[f.layer.id](f.properties);
      const box = document.createElement("div");
      const b = document.createElement("strong");
      b.textContent = title;
      box.append(b);
      if (sub) {
        const s = document.createElement("span");
        s.textContent = sub;
        box.append(s);
      }
      tip.setLngLat(e.lngLat).setDOMContent(box).addTo(map);
    });
    map.on("mouseout", () => tip.remove());
    map.on("click", (e) => {
      const f = hit(e);
      if (!f) return;
      const p = f.properties;
      if (f.layer.id === "metro-st" || f.layer.id === "metro-icon") selectRef.current({ station: p.n });
      if (f.layer.id === "bus-stops") selectRef.current({ stop: p.id, route: null });
      if (f.layer.id === "jam-dhuts") selectRef.current({ hotspot: p.n });
      if (f.layer.id === "thana-fill") selectRef.current({ thana: p.n });
    });

    map.on("load", () => {
      Promise.all([fetch(url("boundaries.json")).then((r) => r.json()), addIcons(map)]).then(([fc]) => {
        const all = new maplibregl.LngLatBounds();
        const labels = [];
        fc.features.forEach((f) => {
          const b = new maplibregl.LngLatBounds();
          const walk = (c) => (typeof c[0] === "number" ? (b.extend(c), all.extend(c)) : c.forEach(walk));
          walk(f.geometry.coordinates);
          bounds.current[f.properties.corp] = b;
          const c = b.getCenter();
          labels.push(point([c.lng, c.lat], { n: `${CORP[f.properties.corp].label}\nCity Corporation` }));
        });
        bounds.current.all = all;
        map.getSource("corpLabels").setData({ type: "FeatureCollection", features: labels });
        setReady(true);
      });
    });
    map.once("idle", () => {
      setPainted(true);
      map.getSource("local")?.setData(url("roads_local.json"));   // heavy layer, fetched after first paint
    });
    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); map.remove(); };
  }, [tomtomKey]);

  // Data-driven sources.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data) return;
    map.getSource("metroLines").setData(data.metro.lines);
    map.getSource("metroSt").setData({
      type: "FeatureCollection",
      features: data.metro.stations.map((s) => ({ ...point(s.p, { n: s.name, no: s.no, open: s.open }), id: s.no })),
    });
    map.getSource("busStops").setData({
      type: "FeatureCollection",
      features: Object.entries(data.bus.stops).map(([id, s]) => point(s.p, { id, n: s.n, r: s.r, corp: s.corp || "out" })),
    });
    map.getSource("dhuts").setData({
      type: "FeatureCollection",
      features: data.jam.dhuts.map((d, i) => ({ ...point(d.p, { n: d.name, am: d.am, pm: d.pm, peak: Math.max(d.am, d.pm), corp: d.corp }), id: i + 1 })),
    });
    map.getSource("thanas").setData(data.thanas);
    map.getSource("raceRoad").setData({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: data.commute.road } });
    map.getSource("vehits").setData({
      type: "FeatureCollection",
      features: data.jam.vehits.map((d) => point(d.p, { n: d.name, cost: d.cost, bottleneck: d.bottleneck })),
    });
  }, [ready, data]);

  // View switch.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready) return;
    const on = new Set(VIEW_LAYERS[view]);
    ALL_VIEW_LAYERS.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on.has(id) ? "visible" : "none"));
    map.setLayoutProperty("rail-base", "visibility", view === "rail" ? "none" : "visible");
    map.setPaintProperty("roads-local", "line-color", view === "roads" ? LOCAL_COLOR : view === "overview" ? "rgba(255,255,255,0.55)" : "#e3e6e9");
    map.setPaintProperty("water", "fill-color", view === "overview" ? "#9fd0f0" : "#cfe2f0");
    map.setPaintProperty("river", "line-color", view === "overview" ? "#9fd0f0" : "#cfe2f0");
    map.setLayoutProperty("park", "visibility", view === "overview" ? "none" : "visible");
    map.setLayoutProperty("airport", "visibility", view === "overview" ? "none" : "visible");
  }, [ready, view]);

  // Road colouring and class filter.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready) return;
    if (view === "overview") {
      map.setPaintProperty("roads-major", "line-color", "#ffffff");
      map.setPaintProperty("roads-major", "line-opacity", 0.8);
      return;
    }
    if (view !== "roads") {
      map.setPaintProperty("roads-major", "line-color", greys);
      map.setPaintProperty("roads-major", "line-opacity", view === "bus" ? 0.55 : 1);
      return;
    }
    const pick = sel.roadClass;
    const inCity = classMatch(ROAD_CLASSES.map((c) => [c.id, !pick || pick === c.id ? c.color : "#d9dde1"]), "#d9dde1");
    const colour = ["case", ["==", ["get", "k"], 1], inCity, "#c6cacf"];
    map.setPaintProperty("roads-major", "line-opacity", 1);
    map.setPaintProperty("roads-major", "line-color", view === "roads" && sel.elevated ? ["case", ["all", ["==", ["get", "e"], 1], ["==", ["get", "k"], 1]], "#111111", "#d9dde1"] : colour);
  }, [ready, view, sel.roadClass, sel.elevated]);

  // Thana choropleth for the overview.
  const metric = sel.metric || "density";
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data) return;
    const b = classBreaks(data.thanas.features.map((f) => f.properties[metric]));
    const ramp = METRICS[metric].ramp;
    map.setPaintProperty("thana-fill", "fill-color", ["step", ["get", metric], ramp[0], b[0], ramp[1], b[1], ramp[2], b[2], ramp[3], b[3], ramp[4]]);
    data.thanas.features.forEach((f) => map.setFeatureState({ source: "thanas", id: f.id }, { on: view === "overview" && f.properties.n === sel.thana }));
  }, [ready, data, metric, sel.thana, view]);

  // City corporation focus.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready) return;
    map.setFilter("mask", ["==", ["get", "corp"], corp === "all" ? "none" : corp === "DNCC" ? "DSCC" : "DNCC"]);
    map.setFilter("thana-fill", corp === "all" ? null : ["==", ["get", "corp"], corp]);
    const pointLayers = ["crossings", "bus-stations", "stands", "ghat-icon", "rail-icon", "jam-dhuts", "bus-stops", "stand-label", "ghat-label", "rail-st-label", "jam-label", "bus-stop-label"];
    pointLayers.forEach((id) => map.setFilter(id, corp === "all" ? null : ["==", ["get", "corp"], corp]));
    const b = bounds.current[corp];
    if (b) map.fitBounds(b, { padding: 36, duration: reduceMotion ? 0 : 700 });
  }, [ready, corp]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready) return;
    const parts = [];
    if (corp !== "all") parts.push(["==", ["get", "corp"], corp]);
    if (view === "overview") parts.push(["!=", ["get", "t"], "metro"]);
    const f = parts.length ? ["all", ...parts] : null;
    map.setFilter("hubs", f);
    map.setFilter("hub-label", view === "hubs" ? ["all", ...parts, ["any", ["!=", ["get", "t"], "metro"], [">=", ["zoom"], 12.5]]] : f);
  }, [ready, corp, view]);

  // Metro trains: one second of animation is one minute of service.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data || view !== "metro" || reduceMotion) {
      if (ready) map.getSource("trains").setData(empty);
      return;
    }
    const at = along(data.commute.metro);
    const run = TRIP.metroMin, gap = 10;
    let raf, last = 0;
    const t0 = performance.now();
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 50) return;
      last = now;
      const minutes = (now - t0) / 1000;
      const feats = [];
      for (let age = minutes % gap; age <= run; age += gap) {
        feats.push(point(at(age / run), { dir: "south" }));
        feats.push(point(at(1 - age / run), { dir: "north" }));
      }
      map.getSource("trains").setData({ type: "FeatureCollection", features: feats });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ready, data, view]);

  // Commute comparison markers.
  const raceLines = useRef(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data) return;
    raceLines.current ||= { metro: along(data.commute.metro), road: along(data.commute.road) };
    const t = view === "commute" ? race ?? 0 : null;
    map.getSource("raceDots").setData(
      t == null ? empty : {
        type: "FeatureCollection",
        features: [
          point(raceLines.current.road(t / TRIP.roadMin), { m: "road", n: "By road" }),
          point(raceLines.current.metro(t / TRIP.metroMin), { m: "metro", n: "By metro" }),
        ],
      }
    );
  }, [ready, data, view, race]);

  // Selections.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data) return;
    const r = view === "bus" && sel.route ? data.bus.routes.find((x) => x.code === sel.route) : null;
    map.getSource("route").setData(r ? { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: r.line } } : empty);
    map.getSource("routeStops").setData({
      type: "FeatureCollection",
      features: r ? r.stops.filter((s) => data.bus.stops[s]).map((s) => point(data.bus.stops[s].p, { n: data.bus.stops[s].n })) : [],
    });
    map.setPaintProperty("bus-corridors", "line-opacity", r ? 0.3 : 1);
    if (r) {
      const b = new maplibregl.LngLatBounds();
      r.line.forEach((c) => b.extend(c));
      map.fitBounds(b, { padding: 60, duration: reduceMotion ? 0 : 700, maxZoom: 14 });
    }
  }, [ready, data, view, sel.route]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !data) return;
    data.metro.stations.forEach((s) => map.setFeatureState({ source: "metroSt", id: s.no }, { on: s.name === sel.station }));
    data.jam.dhuts.forEach((d, i) => map.setFeatureState({ source: "dhuts", id: i + 1 }, { on: d.name === sel.hotspot }));
  }, [ready, data, sel.station, sel.hotspot]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map.getLayer("live")) return;
    map.setLayoutProperty("live", "visibility", view === "jam" && sel.live ? "visible" : "none");
  }, [ready, view, sel.live]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map.getLayer("bus-stations")) return;
    map.setLayoutProperty("bus-stations", "visibility", view === "bus" && sel.busStations ? "visible" : "none");
  }, [ready, view, sel.busStations]);

  useEffect(() => {
    if (!ready || !focus) return;
    mapRef.current[reduceMotion ? "jumpTo" : "flyTo"]({ center: focus.center, zoom: focus.zoom || 14.5 });
  }, [ready, focus]);

  return (
    <>
      <div ref={el} className="map" role="application" aria-label="Map of the Dhaka transport network" />
      {!painted && <div className="map-loading" role="status">Loading the map…</div>}
      <Legend view={view} sel={sel} data={data} />
    </>
  );
}

function Legend({ view, sel, data }) {
  if (view === "overview" && data) {
    const m = sel.metric || "density";
    const b = classBreaks(data.thanas.features.map((f) => f.properties[m]));
    const d = METRICS[m].d;
    return (
      <div className="legend">
        <p>{METRICS[m].label} by thana: {METRICS[m].unit}</p>
        <div className="ramp">
          {METRICS[m].ramp.map((c, i) => (
            <span key={c} style={{ background: c }}><em>{i < 4 ? fmt(b[i], d) : ""}</em></span>
          ))}
        </div>
        {Object.entries(HUB).filter(([k]) => k !== "metro").map(([k, h]) => (
          <p className="row" key={k}><Icon t={k} size={16} />{h.label}</p>
        ))}
      </div>
    );
  }
  if (view === "hubs") {
    return (
      <div className="legend">
        {Object.entries(HUB).filter(([k]) => view === "hubs" || k !== "metro").map(([k, h]) => (
          <p className="row" key={k}><Icon t={k} size={16} />{h.label}</p>
        ))}
        {view === "overview" && (
          <>
            <p className="row"><span className="dot" style={{ background: "#7fbbe3", borderRadius: 2 }} />Water</p>
            <p className="row"><span className="dot" style={{ background: "#a6d38a", borderRadius: 2 }} />Park</p>
          </>
        )}
      </div>
    );
  }
  if (view === "commute") {
    return (
      <div className="legend">
        <p className="row"><span className="bar" style={{ background: MODE.metro }} />MRT Line 6</p>
        <p className="row"><span className="bar" style={{ background: MODE.bus }} />Road path between the same two points</p>
      </div>
    );
  }
  if (view === "bus") {
    return (
      <div className="legend">
        <p>BRTA bus routes along each road</p>
        <svg width="190" height="44" aria-hidden="true">
          {[[1, 2], [10, 5], [20, 8], [35, 12]].map(([n, w], i) => (
            <g key={n} transform={`translate(${6 + i * 46},0)`}>
              <line x1="0" x2="36" y1="14" y2="14" stroke={BUS_RAMP.reduce((c, [k, col]) => (n >= k ? col : c), BUS_RAMP[0][1])} strokeWidth={w} strokeLinecap="round" />
              <text x="18" y="40" textAnchor="middle">{n}</text>
            </g>
          ))}
        </svg>
      </div>
    );
  }
  if (view === "jam") {
    return (
      <div className="legend">
        <p>Peak-hour traffic at the intersection, pcu per hour (DHUTS, 2010 report)</p>
        <svg width="210" height="62" aria-hidden="true">
          {[[4000, 8], [6000, 12], [8000, 16], [10700, 21]].map(([v, r], i) => (
            <g key={v} transform={`translate(${24 + i * 52},0)`}>
              <circle cx="0" cy={44 - r} r={r} fill={JAM_RAMP.reduce((c, [k, col]) => (v >= k ? col : c), JAM_RAMP[0][1])} opacity="0.85" />
              <text x="0" y="58" textAnchor="middle">{fmt(v)}</text>
            </g>
          ))}
        </svg>
        <p className="row"><span className="ring" />Bottleneck in the 2024 Google-traffic study</p>
        <p className="row"><span className="dot hollow" />Rail level crossing</p>
        {sel.live && <p className="row"><span className="bar" />Live speed against free flow (TomTom)</p>}
      </div>
    );
  }
  if (view === "stands") {
    return (
      <div className="legend">
        {[["CNG auto-rickshaw", MODE.stand], ["Cycle rickshaw", "#E69F00"], ["Motorcycle", "#CC79A7"], ["Not specified", "#8d949c"]].map(([l, c]) => (
          <p className="row" key={l}><span className="dot" style={{ background: c }} />{l}</p>
        ))}
      </div>
    );
  }
  if (view === "rail") {
    return (
      <div className="legend">
        <p className="row"><Icon t="rail" size={16} />Railway station</p>
        <p className="row"><span className="dot hollow" />Level crossing</p>
        <p className="row"><Icon t="launch" size={16} />Boat ghat or launch terminal</p>
      </div>
    );
  }
  if (view === "metro") {
    return (
      <div className="legend">
        <p className="row"><span className="bar" style={{ background: MODE.metro }} />MRT Line 6, open</p>
        <p className="row"><Icon t="metro" size={16} />Station</p>
        <p className="row"><span className="bar dashed" style={{ color: MODE.metro }} />Under construction</p>
        <p className="row"><span className="dot" style={{ background: MODE.bus, opacity: 0.55 }} />BRTA bus stoppage</p>
        <p className="row"><span className="dot" style={{ background: "#111" }} />Train, 1 second = 1 minute</p>
      </div>
    );
  }
  return (
    <div className="legend">
      <p className="row"><span className="bar dashed" style={{ color: "#6b7280" }} />Road under construction</p>
      <p className="row"><span className="bar" style={{ background: LOCAL_COLOR }} />Local street</p>
    </div>
  );
}
