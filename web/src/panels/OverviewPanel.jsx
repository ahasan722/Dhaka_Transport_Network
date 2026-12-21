import React, { useMemo } from "react";
import { ROAD_CLASSES, LOCAL_COLOR, CORP, HUB, MODE, METRICS, classBreaks, classColor, fmt } from "../theme.js";

const CLASSES = [...ROAD_CLASSES, { id: "local", label: "Local street", color: LOCAL_COLOR }];
const darkText = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
};

export default function OverviewPanel({ data, corp, sel, select, setFocus }) {
  const s = data.summary;
  const metric = sel.metric || "density";
  const M = METRICS[metric];
  const corps = corp === "all" ? ["DNCC", "DSCC"] : [corp];
  const all = data.thanas.features.map((f) => f.properties);
  const breaks = useMemo(() => classBreaks(all.map((p) => p[metric])), [data, metric]);
  const rows = all.filter((p) => corps.includes(p.corp)).sort((a, b) => b[metric] - a[metric]);
  const max = rows[0]?.[metric] || 1;
  const picked = all.find((p) => p.n === sel.thana);
  const total = (c) => Object.values(s.road_km[c]).reduce((a, b) => a + b, 0);
  const main = (c) => total(c) - s.road_km[c].local;
  const hubCount = (t, c) => data.hubs.features.filter((f) => f.properties.t === t && f.properties.corp === c && f.properties.open !== false).length;
  const nets = [
    { label: "Main roads", color: "#ae017e", v: main },
    { label: "Roads with a BRTA bus route", color: MODE.bus, v: (c) => s.bus_corridor_km[c] },
    { label: "Railway", color: MODE.rail, v: (c) => s.rail_km[c] },
    { label: "Metro, MRT Line 6", color: MODE.metro, v: (c) => s.metro_km[c] },
  ];
  const netMax = Math.max(...corps.flatMap((c) => nets.map((n) => n.v(c))));
  const coverMax = Math.max(...corps.map((c) => (s.cover[c].water_km2 / s.area_km2[c]) * 100));
  const pick = (p) => { select({ thana: p.n }); setFocus({ center: p.c, zoom: 13 }); };
  const low = rows[rows.length - 1];

  return (
    <>
      <h2>Overview</h2>
      <p className="lede">
        {rows[0].n} ranks first of {rows.length} thanas for {M.label.toLowerCase()}: {fmt(rows[0][metric], M.d)}. {low.n} is last: {fmt(low[metric], M.d)}.
      </p>

      <div className="seg small" role="group" aria-label="Indicator shown on the map">
        {Object.entries(METRICS).map(([id, m]) => (
          <button key={id} className={metric === id ? "on" : ""} aria-pressed={metric === id} onClick={() => select({ metric: id })}>{m.label}</button>
        ))}
      </div>
      <h3>{M.label} by thana: {M.unit}</h3>
      <div className="bars rank" key={metric + corp}>
        {rows.map((p, i) => (
          <button key={p.n} className={`bar-row one ${sel.thana === p.n ? "on" : ""}`} aria-pressed={sel.thana === p.n} onClick={() => pick(p)}>
            <span className="bar-name"><em>{i + 1}</em>{p.n}</span>
            <span className="bar-line">
              <span className="bar-track"><span className="bar-fill" style={{ width: `${(p[metric] / max) * 100}%`, background: classColor(metric, breaks, p[metric]), outline: "1px solid rgba(0,0,0,.18)" }} /></span>
              <span className="bar-val">{fmt(p[metric], M.d)}</span>
            </span>
          </button>
        ))}
      </div>
      {picked ? (
        <div className="detail">
          <strong>{picked.n}, {CORP[picked.corp].label}</strong>
          <p>
            {fmt(picked.area, 1)} km², {fmt(picked.road_km)} km of road ({fmt(picked.main_km)} km main), {picked.bus} BRTA bus routes,{" "}
            {fmt(picked.water, 1)}% water, {picked.crossings} level crossings, {picked.metro} metro stations.
          </p>
        </div>
      ) : (
        <p className="hint">Select a thana for its full profile. Colours match the map.</p>
      )}

      <h3>Length of each network, km</h3>
      <div className="bars">
        {nets.map((n) => (
          <div className="bar-row static" key={n.label}>
            <span className="bar-name">{n.label}</span>
            {corps.map((c) => (
              <span className="bar-line" key={c}>
                {corp === "all" && <span className="bar-key">{CORP[c].short}</span>}
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(n.v(c) / netMax) * 100}%`, background: n.color }} /></span>
                <span className="bar-val">{fmt(n.v(c), 1)}</span>
              </span>
            ))}
          </div>
        ))}
      </div>

      <h3>Share of road length by class</h3>
      {corps.map((c) => (
        <div className="stack-row" key={c}>
          <span className="stack-key">{CORP[c].short}</span>
          <span className="stack">
            {CLASSES.map((k) => {
              const pct = (s.road_km[c][k.id] / total(c)) * 100;
              return (
                <span key={k.id} className="seg-fill" style={{ width: `${pct}%`, background: k.color, color: darkText(k.color) ? "#16191d" : "#fff" }} title={`${k.label}: ${fmt(pct, 1)}%`}>
                  {pct >= 7 ? `${fmt(pct)}%` : ""}
                </span>
              );
            })}
          </span>
        </div>
      ))}
      <p className="key wrap">
        {CLASSES.map((k) => (
          <span key={k.id}><i className="sq" style={{ background: k.color }} />{k.label}</span>
        ))}
      </p>

      <h3>Water and parks, share of area</h3>
      <div className="bars">
        {corps.map((c) => {
          const w = (s.cover[c].water_km2 / s.area_km2[c]) * 100, p = (s.cover[c].park_km2 / s.area_km2[c]) * 100;
          return (
            <div className="bar-row static" key={c}>
              <span className="bar-name">{CORP[c].label}</span>
              <span className="bar-line wide">
                <span className="bar-key">Water</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(w / coverMax) * 100}%`, background: "#56B4E9" }} /></span>
                <span className="bar-val">{fmt(w, 1)}% ({fmt(s.cover[c].water_km2, 1)} km²)</span>
              </span>
              <span className="bar-line wide">
                <span className="bar-key">Parks</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(p / coverMax) * 100}%`, background: "#009E73" }} /></span>
                <span className="bar-val">{fmt(p, 1)}% ({fmt(s.cover[c].park_km2, 1)} km²)</span>
              </span>
            </div>
          );
        })}
      </div>

      <h3>Terminals and stations</h3>
      <table className="facts">
        <thead><tr><th />{corps.map((c) => <th key={c}>{CORP[c].short}</th>)}</tr></thead>
        <tbody>
          {Object.entries(HUB).map(([t, h]) => (
            <tr key={t}>
              <td><i className="dot" style={{ background: h.color, marginRight: 8 }} />{h.label}{t === "metro" ? ", open" : ""}</td>
              {corps.map((c) => <td key={c}>{hubCount(t, c)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      <p className="source">
        Roads, water, parks, rail and stations: OpenStreetMap, extract of {s.osm_date}. Thana outlines: geoBoundaries (BBS, 2011 census
        geography). Bus routes: BRTA fare chart, September 2026, routed along main roads. Map classes are quintiles of the 41 thanas.
      </p>
    </>
  );
}
