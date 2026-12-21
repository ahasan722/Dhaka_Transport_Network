import React from "react";
import { CORP } from "../theme.js";

export default function RailPanel({ data, corp, setFocus }) {
  const corps = corp === "all" ? ["DNCC", "DSCC"] : [corp];
  const inCorp = (f) => corps.includes(f.properties.corp);
  const stations = data.railStations.features.filter(inCorp);
  const ghats = data.ghats.features.filter(inCorp);
  const c = data.summary.counts;
  const crossings = corps.reduce((a, k) => a + (c.level_crossing[k] || 0), 0);
  const go = (f, zoom) => setFocus({ center: f.geometry.coordinates, zoom });

  return (
    <>
      <h2>Rail and boats</h2>
      <p className="lede">
        The railway crosses roads at street level at {crossings} mapped points in {corp === "all" ? "the two corporations" : CORP[corp].label}.
      </p>
      <table className="facts">
        <thead><tr><th />{corps.map((k) => <th key={k}>{CORP[k].short}</th>)}</tr></thead>
        <tbody>
          <tr><td>Level crossings</td>{corps.map((k) => <td key={k}>{c.level_crossing[k] || 0}</td>)}</tr>
          <tr><td>Railway stations</td>{corps.map((k) => <td key={k}>{c.rail_station[k] || 0}</td>)}</tr>
          <tr><td>Boat ghats and launch terminals</td>{corps.map((k) => <td key={k}>{c.ghat[k] || 0}</td>)}</tr>
        </tbody>
      </table>

      <h3>Railway stations</h3>
      <ul className="plain">
        {stations.map((f, i) => (
          <li key={i}><button className="link" onClick={() => go(f, 15)}>{f.properties.n}</button></li>
        ))}
      </ul>
      <h3>Boat ghats and launch terminals</h3>
      <ul className="plain">
        {ghats.filter((f) => f.properties.n).map((f, i) => (
          <li key={i}><button className="link" onClick={() => go(f, 15.5)}>{f.properties.n.replace(/, Ferry (terminal|service)$/, "")}</button></li>
        ))}
      </ul>
      <p className="source">Rail lines, stations, crossings and ghats: OpenStreetMap, extract of {data.summary.osm_date}.</p>
    </>
  );
}
