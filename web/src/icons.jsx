import React from "react";
import { HUB } from "./theme.js";

// Pictograms drawn on a 24 x 24 grid, shown white on a coloured disc.
const GLYPH = {
  airport:
    '<path d="M12 2.2 13.5 9 21 13.4v2.1L13.5 13l-.4 5.8 2.5 1.9V22L12 21l-3.6 1v-1.3l2.5-1.9-.4-5.8L3 15.500v-2.1L10.500 9z"/>',
  bus_terminal:
    '<path fill-rule="evenodd" d="M6 4h12a2 2 0 0 1 2 2v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2zm.5 3v5h11V7zm0 7v1.800h2.500V14zm8.500 0v1.800h2.500V14z"/><path d="M6 18.600h3v2H6zm9 0h3v2h-3z"/>',
  rail:
    '<path fill-rule="evenodd" d="M8 3h8a3 3 0 0 1 3 3v9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a3 3 0 0 1 3-3zm-.5 3.500V11h9V6.500zm0 6.500v2h2v-2zm7 0v2h2v-2z"/><path d="M8.200 17.600 6 21h2l2.200-3.400zm7.600 0L18 21h-2l-2.200-3.400z"/>',
  launch: '<path d="M3 15h18l-3 5H6zM8 14v-4h8v4zM11 9V5h2v4z"/>',
  metro: '<path d="M5 19V5h3l4 7 4-7h3v14h-3v-8l-4 7-4-7v8z"/>',
};

export function badgeSvg(type, color, px = 32) {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32">` +
    `<circle cx="16" cy="16" r="14.500" fill="${color}" stroke="#ffffff" stroke-width="2"/>` +
    `<g transform="translate(5.200 5.200) scale(0.900)" fill="#ffffff">${GLYPH[type]}</g></svg>`
  );
}
export const badgeUrl = (type, color, px) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(badgeSvg(type, color, px))}`;

// Images registered on the map: one per hub type, plus a grey metro badge for stations not yet open.
export const MAP_ICONS = [
  ...Object.entries(HUB).map(([t, h]) => [`hub-${t}`, t, h.color]),
  ["hub-metro-off", "metro", "#8d949c"],
];

export function Icon({ t, size = 18, muted = false }) {
  return <img className="ico" src={badgeUrl(t, muted ? "#8d949c" : HUB[t].color, size * 2)} width={size} height={size} alt="" />;
}
