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

export const VIEWS = [
  { id: "roads", label: "Road types", color: "#ae017e" },
  { id: "metro", label: "Metro rail", color: MODE.metro },
  { id: "bus", label: "Bus routes", color: MODE.bus },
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
