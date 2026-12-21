import React, { useState } from "react";
import { scaleLinear } from "d3";
import { MODE, CORP, fmt } from "../theme.js";
import { TOMTOM_KEY } from "../config.js";

export default function JamPanel({ data, corp, sel, select, setFocus }) {
  const [hover, setHover] = useState(null);
  const rows = data.jam.dhuts
    .filter((d) => corp === "all" || d.corp === corp)
    .map((d) => ({ ...d, peak: Math.max(d.am, d.pm) }))
    .sort((a, b) => b.peak - a.peak);
  const veh = [...data.jam.vehits].sort((a, b) => b.cost - a.cost);
  const rowH = 21, left = 132, right = 318;
  const x = scaleLinear([3000, 11000], [left, right]);
  const ticks = [4000, 6000, 8000, 10000];
  const vx = scaleLinear([0, 80], [0, 100]);
  const pick = (d) => { select({ hotspot: d.name }); setFocus({ center: d.p, zoom: 14.6 }); };
  const cross = corp === "all" ? data.summary.counts.level_crossing.DNCC + data.summary.counts.level_crossing.DSCC : data.summary.counts.level_crossing[corp];

  return (
    <>
      <h2>Traffic jam</h2>
      <p className="lede">
        No open citywide congestion dataset was found for Dhaka. This view maps two published sets of measured points, plus the {cross} rail
        level crossings in {corp === "all" ? "the two corporations" : CORP[corp].label}.
      </p>
      {TOMTOM_KEY && (
        <label className="check">
          <input type="checkbox" checked={!!sel.live} onChange={(e) => select({ live: e.target.checked })} />
          Show live traffic speed from TomTom
        </label>
      )}

      <h3>Peak-hour traffic at major intersections, DHUTS study</h3>
      <svg className="dumbbell" viewBox={`0 0 340 ${rows.length * rowH + 34}`} role="img" aria-label="Morning and evening peak traffic volume by intersection">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1="18" y2={rows.length * rowH + 22} stroke="#eceef0" />
            <text x={x(t)} y="12" textAnchor="middle" className="t-mute">{fmt(t)}</text>
          </g>
        ))}
        {rows.map((d, i) => {
          const y = 30 + i * rowH;
          const on = sel.hotspot === d.name || hover === d.no;
          return (
            <g key={d.no} className={`db ${on ? "on" : ""}`} tabIndex="0" onClick={() => pick(d)} onMouseEnter={() => setHover(d.no)} onMouseLeave={() => setHover(null)}
               onFocus={() => setHover(d.no)} onBlur={() => setHover(null)} onKeyDown={(e) => e.key === "Enter" && pick(d)}>
              <rect x="0" y={y - rowH / 2} width="340" height={rowH} fill={on ? "#f4f5f6" : "transparent"} />
              <text x={left - 10} y={y + 4} textAnchor="end" className="t-name">{d.name}</text>
              <line x1={x(d.am)} x2={x(d.pm)} y1={y} y2={y} stroke="#9aa1a9" strokeWidth="2" />
              <circle cx={x(d.am)} cy={y} r="4.5" fill="#fff" stroke={MODE.jam} strokeWidth="2" />
              <circle cx={x(d.pm)} cy={y} r="4.5" fill={MODE.jam} stroke="#fff" strokeWidth="1" />
            </g>
          );
        })}
      </svg>
      <p className="key">
        <span><i className="dot hollow red" /> morning peak</span>
        <span><i className="dot red" /> evening peak</span>
        <span>passenger car units per hour</span>
      </p>
      <p className="hint">
        {hover && rows.find((r) => r.no === hover)
          ? (() => { const d = rows.find((r) => r.no === hover); return `${d.name}: ${fmt(d.am)} in the morning peak, ${fmt(d.pm)} in the evening.`; })()
          : "Point at a row for the figures, or select it to zoom to the intersection."}
      </p>

      <h3>Where congestion spreads from, central Dhaka, 2024</h3>
      <div className="bars thresh">
        {veh.map((d) => (
          <button key={d.name} className="bar-row one" onClick={() => setFocus({ center: d.p, zoom: 14.6 })}>
            <span className="bar-name">{d.name}</span>
            <span className="bar-line">
              <span className="bar-track">
                <span className="bar-fill" style={{ width: `${vx(d.cost)}%`, background: d.bottleneck ? "#111" : "#9aa1a9" }} />
                <span className="bar-mark" style={{ left: `${vx(50)}%` }} />
              </span>
              <span className="bar-val">{fmt(d.cost, 1)}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="hint">Congestion spread score for eight intersections. The study treats a score above 50, the marked line, as a bottleneck.</p>

      <p className="source">
        Intersection counts: JICA, Dhaka Urban Transport Network Development Study (DHUTS), final report of 2010, table 23.2-1 (
        <a href="https://openjicareport.jica.go.jp/pdf/11996774_11.pdf" target="_blank" rel="noreferrer">PDF</a>). Spread scores: Sarker, Sakib and
        Nower, VEHITS 2025, from Google Maps traffic snapshots of January to March 2024 (
        <a href="https://doi.org/10.5220/0013296200003941" target="_blank" rel="noreferrer">doi</a>). Point locations are approximate.
        Level crossings: OpenStreetMap.
      </p>
    </>
  );
}
