import React from "react";
import { scaleLinear, max } from "d3";
import { MODE, fmt } from "../theme.js";

export default function MetroPanel({ data, corp, sel, select, setFocus, metroLinks }) {
  const st = data.metro.stations;
  const open = st.filter((s) => s.open);
  const planned = st.filter((s) => !s.open);
  const top = 14, len = 500, gap = 34;
  const y = scaleLinear([0, open[open.length - 1].km], [top, top + len]);
  const yOf = (s) => (s.open ? y(s.km) : top + len + gap * (planned.indexOf(s) + 1));
  const bar = scaleLinear([0, max(st, (s) => metroLinks[s.name] || 0)], [0, 84]);
  const firstSouth = open.find((s) => s.corp === "DSCC");
  const yBorder = firstSouth ? (y(firstSouth.km) + y(open[open.indexOf(firstSouth) - 1].km)) / 2 : null;
  const pick = (s) => { select({ station: s.name }); setFocus({ center: s.p, zoom: 14.6 }); };
  const best = [...open].sort((a, b) => metroLinks[b.name] - metroLinks[a.name])[0];

  return (
    <>
      <h2>Metro rail</h2>
      <p className="lede">
        MRT Line 6 has {open.length} stations open over {fmt(data.metro.length_km, 1)} km of track between {open[0].name} and{" "}
        {open[open.length - 1].name}. {best.name} has the most bus routes at its door: {metroLinks[best.name]}.
      </p>

      <h3>Bus routes stopping within 400 m of each station</h3>
      <svg className="strip" viewBox={`0 0 340 ${top + len + gap * planned.length + 22}`} role="list" aria-label="MRT Line 6 stations from north to south">
        <line x1="14" x2="14" y1={top} y2={top + len} stroke={MODE.metro} strokeWidth="5" strokeLinecap="round" />
        {planned.length > 0 && (
          <line x1="14" x2="14" y1={top + len} y2={yOf(planned[planned.length - 1])} stroke={MODE.metro} strokeWidth="3" strokeDasharray="3 4" />
        )}
        {yBorder && (
          <g>
            <line x1="26" x2="340" y1={yBorder} y2={yBorder} stroke="#c9ced4" strokeDasharray="2 3" />
            <text x="340" y={yBorder + 4} textAnchor="end" className="t-mute halo">Dhaka North above, Dhaka South below</text>
          </g>
        )}
        {st.map((s) => {
          const on = sel.station === s.name;
          const off = corp !== "all" && s.corp !== corp;
          const n = metroLinks[s.name] || 0;
          return (
            <g
              key={s.name} role="listitem" tabIndex="0" className={`st ${on ? "on" : ""} ${off ? "off" : ""}`}
              transform={`translate(0,${yOf(s)})`} onClick={() => pick(s)}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), pick(s))}
            >
              <rect x="0" y="-10" width="340" height="20" fill="transparent" />
              <circle cx="14" cy="0" r={on ? 7 : 5} fill="#fff" stroke={s.open ? MODE.metro : "#8d949c"} strokeWidth="2.6" />
              <text x="30" y="4" className="t-name">{s.name}</text>
              {s.open ? (
                <>
                  <text x="214" y="4" textAnchor="end" className="t-mute">{fmt(s.km, 1)} km</text>
                  <rect x="224" y="-5" width={Math.max(bar(n), n ? 2 : 0)} height="10" fill={MODE.bus} rx="1" />
                  <text x={224 + bar(n) + 6} y="4" className="t-val">{n}</text>
                </>
              ) : (
                <text x="224" y="4" className="t-mute">under construction</text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="hint">
        Distance is along the track from {open[0].name}. Select a station to zoom to it. The moving trains on the map use the 38-minute
        run time and a 10-minute spacing; they are not live positions.
      </p>

      <p className="source">
        Track and stations: OpenStreetMap, extract of {data.summary.osm_date}. Bus stoppages: BRTA Dhaka Metro fare chart, September 2026.
        The Motijheel to Kamalapur extension is 1.16 km; opening is now expected in July 2027 (
        <a href="https://www.dhakatribune.com/bangladesh/dhaka/427609/kamalapur-waits-as-metro-rail-opening-slips-to" target="_blank" rel="noreferrer">Dhaka Tribune</a>).
      </p>
    </>
  );
}
