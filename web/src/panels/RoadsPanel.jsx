import React from "react";
import { scaleLinear } from "d3";
import { ROAD_CLASSES, CORP, fmt } from "../theme.js";

export default function RoadsPanel({ data, corp, sel, select }) {
  const s = data.summary;
  const corps = corp === "all" ? ["DNCC", "DSCC"] : [corp];
  const total = (c) => Object.values(s.road_km[c]).reduce((a, b) => a + b, 0);
  const all = corps.reduce((a, c) => a + total(c), 0);
  const max = Math.max(...corps.flatMap((c) => ROAD_CLASSES.map((k) => s.road_km[c][k.id])));
  const x = scaleLinear([0, max], [0, 100]);

  return (
    <>
      <h2>Road types</h2>
      <p className="lede">
        {fmt(all)} km of road is mapped inside {corp === "all" ? "the two city corporations" : CORP[corp].label}. Local streets make up{" "}
        {fmt((corps.reduce((a, c) => a + s.road_km[c].local, 0) / all) * 100)}% of it.
      </p>

      <h3>Main roads by class, km</h3>
      <div className="bars">
        {ROAD_CLASSES.map((k) => {
          const on = sel.roadClass === k.id;
          return (
            <button
              key={k.id}
              className={`bar-row ${on ? "on" : ""} ${sel.roadClass && !on ? "dim" : ""}`}
              aria-pressed={on}
              onClick={() => select({ roadClass: on ? null : k.id, elevated: false })}
            >
              <span className="bar-name">{k.label}</span>
              {corps.map((c) => (
                <span className="bar-line" key={c}>
                  {corp === "all" && <span className="bar-key">{CORP[c].short}</span>}
                  <span className="bar-track">
                    <span className="bar-fill" style={{ width: `${x(s.road_km[c][k.id])}%`, background: k.color }} />
                  </span>
                  <span className="bar-val">{fmt(s.road_km[c][k.id], 1)}</span>
                </span>
              ))}
            </button>
          );
        })}
      </div>
      <p className="hint">Select a class to show only those roads on the map.</p>

      <h3>Network at a glance</h3>
      <table className="facts">
        <thead>
          <tr>
            <th />
            {corps.map((c) => <th key={c}>{CORP[c].short}</th>)}
          </tr>
        </thead>
        <tbody>
          <tr><td>Local streets, km</td>{corps.map((c) => <td key={c}>{fmt(s.road_km[c].local)}</td>)}</tr>
          <tr><td>All roads, km</td>{corps.map((c) => <td key={c}>{fmt(total(c))}</td>)}</tr>
          <tr><td>Area, km²</td>{corps.map((c) => <td key={c}>{fmt(s.area_km2[c], 1)}</td>)}</tr>
          <tr><td>Road per km² of area, km</td>{corps.map((c) => <td key={c}>{fmt(total(c) / s.area_km2[c], 1)}</td>)}</tr>
          <tr><td>Flyovers and bridges, km</td>{corps.map((c) => <td key={c}>{fmt(s.elevated_km[c], 1)}</td>)}</tr>
          <tr><td>Tagged one-way, km</td>{corps.map((c) => <td key={c}>{fmt(s.oneway_km[c])}</td>)}</tr>
        </tbody>
      </table>
      <label className="check">
        <input type="checkbox" checked={!!sel.elevated} onChange={(e) => select({ elevated: e.target.checked, roadClass: null })} />
        Show flyovers and bridges on the map
      </label>

      <p className="source">
        Road lines and classes: OpenStreetMap, extract of {s.osm_date}. Lengths are measured along the mapped centre lines inside each
        corporation outline; both carriageways of a divided road are counted.
      </p>
    </>
  );
}
