import React from "react";
import { CORP } from "../theme.js";

const TYPES = ["CNG auto-rickshaw", "Cycle rickshaw", "Motorcycle", "Not specified"];

export default function StandsPanel({ data, corp, setFocus }) {
  const corps = corp === "all" ? ["DNCC", "DSCC"] : [corp];
  const rows = data.stands.features.filter((f) => corps.includes(f.properties.corp));
  const count = (t, c) => rows.filter((f) => f.properties.v === t && f.properties.corp === c).length;
  const named = rows.filter((f) => f.properties.n);

  return (
    <>
      <h2>CNG and rickshaw stands</h2>
      <p className="lede">
        Only {rows.length} stands are mapped in {corp === "all" ? "the two corporations" : CORP[corp].label}. There is no open register of
        CNG, rickshaw or taxi stands for Dhaka, so this view shows what volunteers have added to OpenStreetMap and is far from complete.
      </p>
      <h3>Mapped stands by vehicle</h3>
      <table className="facts">
        <thead><tr><th />{corps.map((c) => <th key={c}>{CORP[c].short}</th>)}</tr></thead>
        <tbody>
          {TYPES.map((t) => (
            <tr key={t}><td>{t}</td>{corps.map((c) => <td key={c}>{count(t, c)}</td>)}</tr>
          ))}
        </tbody>
      </table>
      {named.length > 0 && (
        <>
          <h3>Named stands</h3>
          <ul className="plain">
            {named.map((f, i) => (
              <li key={i}><button className="link" onClick={() => setFocus({ center: f.geometry.coordinates, zoom: 16 })}>{f.properties.n}</button></li>
            ))}
          </ul>
        </>
      )}
      <p className="source">Stands: OpenStreetMap points tagged as taxi stands, extract of {data.summary.osm_date}.</p>
    </>
  );
}
