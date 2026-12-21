import React from "react";
import { HUB, CORP } from "../theme.js";

export default function HubsPanel({ data, corp, setFocus }) {
  const rows = data.hubs.features.filter((f) => corp === "all" || f.properties.corp === corp);
  const n = rows.filter((f) => f.properties.t !== "metro").length;
  return (
    <>
      <h2>Terminals and hubs</h2>
      <p className="lede">
        {n} airports, bus terminals, railway stations and launch terminals, and {rows.length - n} metro stations, in{" "}
        {corp === "all" ? "the two corporations" : CORP[corp].label}.
      </p>
      {Object.entries(HUB).map(([t, h]) => {
        const list = rows.filter((f) => f.properties.t === t);
        if (!list.length) return null;
        return (
          <section key={t}>
            <h3><i className="dot" style={{ background: h.color, marginRight: 8 }} />{h.label}s</h3>
            <ul className={`plain ${list.length < 5 ? "single" : ""}`}>
              {list.map((f) => (
                <li key={f.properties.n}>
                  <button className="link" onClick={() => setFocus({ center: f.geometry.coordinates, zoom: t === "airport" ? 13.5 : 15 })}>{f.properties.n}</button>
                  {f.properties.open === false ? " (under construction)" : ""}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="source">
        Locations: OpenStreetMap, extract of {data.summary.osm_date}. Bus terminals listed are the four main terminals mapped as bus
        stations; smaller stands and counters are in the Bus routes view.
      </p>
    </>
  );
}
