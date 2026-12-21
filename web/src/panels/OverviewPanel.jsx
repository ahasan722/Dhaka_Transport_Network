import React from "react";
import { ROAD_CLASSES, LOCAL_COLOR, CORP, HUB, fmt } from "../theme.js";

const CLASSES = [...ROAD_CLASSES, { id: "local", label: "Local street", color: LOCAL_COLOR }];

export default function OverviewPanel({ data, corp }) {
  const s = data.summary;
  const corps = corp === "all" ? ["DNCC", "DSCC"] : [corp];
  const total = (c) => Object.values(s.road_km[c]).reduce((a, b) => a + b, 0);
  const hubCount = (t, c) => data.hubs.features.filter((f) => f.properties.t === t && f.properties.corp === c && f.properties.open !== false).length;
  const coverMax = Math.max(...corps.map((c) => (s.cover[c].water_km2 / s.area_km2[c]) * 100));

  return (
    <>
      <h2>Overview</h2>
      <p className="lede">
        {corps.map((c) => `${CORP[c].label} covers ${fmt(s.area_km2[c])} km² with ${fmt(total(c))} km of mapped road`).join(". ")}.
      </p>

      <h3>Share of road length by class</h3>
      {corps.map((c) => (
        <div className="stack-row" key={c}>
          <span className="stack-key">{CORP[c].short}</span>
          <span className="stack">
            {CLASSES.map((k) => {
              const pct = (s.road_km[c][k.id] / total(c)) * 100;
              return (
                <span key={k.id} className="seg-fill" style={{ width: `${pct}%`, background: k.color, color: k.id === "local" || k.id === "tertiary" ? "#16191d" : "#fff" }} title={`${k.label}: ${fmt(pct, 1)}%`}>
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
        Roads, water, parks and stations: OpenStreetMap, extract of {s.osm_date}. Water and park figures are the mapped polygons inside
        each corporation outline. Use the views on the left for each mode.
      </p>
    </>
  );
}
