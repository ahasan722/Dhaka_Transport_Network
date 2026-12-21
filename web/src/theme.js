import { quantile } from "d3";
// Colour and naming choices shared by the map and the charts.

// Road hierarchy: ColorBrewer RdPu, darkest for the highest class.
export const ROAD_CLASSES = [
  { id: "expressway", label: "Expressway", color: "#49006a", width: 3.2 },
  { id: "trunk", label: "Trunk road", color: "#ae017e", width: 2.8 },
  { id: "primary", label: "Primary road", color: "#dd3497", width: 2.3 },
  { id: "secondary", label: "Secondary road", color: "#f768a1", width: 1.8 },
  { id: "tertiary", label: "Tertiary road", color: "#fa9fb5", width: 1.3 },
];
export const LOCAL_COLOR = "#c9ced4";

// Modes: Okabe-Ito colour-blind safe set.
export const MODE = {
  metro: "#D55E00",
  bus: "#0072B2",
  stand: "#009E73",
  rail: "#3b3b3b",
  water: "#56B4E9",
  jam: "#cb181d",
};

// Bus load per road segment: ColorBrewer Blues.
export const BUS_RAMP = [
  [1, "#9ecae1"],
  [5, "#6baed6"],
  [10, "#4292c6"],
  [20, "#2171b5"],
  [35, "#08306b"],
];

// Peak-hour traffic volume: ColorBrewer Reds.
export const JAM_RAMP = [
  [3500, "#fcae91"],
  [6000, "#fb6a4a"],
  [8000, "#de2d26"],
  [10700, "#a50f15"],
];

export const CORP = {
  DNCC: { label: "Dhaka North", short: "North" },
  DSCC: { label: "Dhaka South", short: "South" },
};

export const HUB = {
  airport: { label: "Airport", color: "#CC79A7" },
  bus_terminal: { label: "Bus terminal", color: "#0072B2" },
  rail: { label: "Railway station", color: "#3b3b3b" },
  launch: { label: "Launch terminal", color: "#56B4E9" },
  metro: { label: "Metro station", color: "#D55E00" },
};

// Trip shares by mode: JICA household survey, 2009, as published by DTCA.
export const MODE_SHARE = [
  { mode: "Rickshaw", pct: 38.3, color: "#E69F00" },
  { mode: "Public bus", pct: 28.3, color: "#0072B2" },
  { mode: "Walk", pct: 19.8, color: "#009E73" },
  { mode: "CNG auto-rickshaw", pct: 6.6, color: "#56B4E9" },
  { mode: "Car", pct: 5.1, color: "#CC79A7" },
  { mode: "Private bus", pct: 1.8, color: "#D55E00" },
];

// Uttara North to Motijheel, minutes.
export const TRIP = { metroMin: 38, roadMin: 105 };

export const VIEWS = [
  { id: "overview", label: "Overview", color: "#16191d" },
  { id: "roads", label: "Road types", color: "#ae017e" },
  { id: "metro", label: "Metro rail", color: MODE.metro },
  { id: "bus", label: "Bus routes", color: MODE.bus },
  { id: "commute", label: "Commute time", color: "#E69F00" },
  { id: "hubs", label: "Terminals and hubs", color: "#CC79A7" },
  { id: "stands", label: "CNG and rickshaw stands", color: MODE.stand },
  { id: "rail", label: "Rail and boats", color: MODE.rail },
  { id: "jam", label: "Traffic jam", color: MODE.jam },
];

export const fmt = (v, d = 0) =>
  v == null ? "" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export function distanceM(a, b) {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[1] - a[1]) * r, dLon = (b[0] - a[0]) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Position along a polyline: returns a function of the fraction travelled (0 to 1).
export function along(coords) {
  const cum = [0];
  for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distanceM(coords[i - 1], coords[i]));
  const total = cum[cum.length - 1];
  return (f) => {
    const d = Math.max(0, Math.min(1, f)) * total;
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const t = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [coords[i - 1][0] + (coords[i][0] - coords[i - 1][0]) * t, coords[i - 1][1] + (coords[i][1] - coords[i - 1][1]) * t];
  };
}

// Thana indicators for the overview map. Ramps are ColorBrewer sequential schemes.
export const METRICS = {
  density: { label: "Road density", unit: "km of road per km²", d: 1, ramp: ["#ffffcc", "#a1dab4", "#41b6c4", "#2c7fb8", "#253494"] },
  bus: { label: "Bus routes", unit: "BRTA routes passing through", d: 0, ramp: ["#feebe2", "#fbb4b9", "#f768a1", "#c51b8a", "#7a0177"] },
  water: { label: "Water", unit: "% of area under water", d: 1, ramp: ["#f1eef6", "#bdc9e1", "#74a9cf", "#2b8cbe", "#045a8d"] },
  main_density: { label: "Main roads", unit: "km of main road per km²", d: 1, ramp: ["#ffffd4", "#fed98e", "#fe9929", "#d95f0e", "#993404"] },
};

// Four quantile breaks giving five classes.
export function classBreaks(values) {
  const v = [...values].sort((a, b) => a - b);
  const b = [0.2, 0.4, 0.6, 0.8].map((q) => quantile(v, q));
  return b.map((x, i) => (i > 0 && x <= b[i - 1] ? b[i - 1] + 1e-6 : x));
}
export function classColor(metric, breaks, value) {
  const i = breaks.findIndex((b) => value < b);
  return METRICS[metric].ramp[i === -1 ? 4 : i];
}
