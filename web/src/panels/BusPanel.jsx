import React, { useMemo, useState } from "react";
import { scaleLinear } from "d3";
import { MODE, CORP, fmt } from "../theme.js";

export default function BusPanel({ data, corp, sel, select, setFocus }) {
  const { routes, stops, names } = data.bus;
  const [q, setQ] = useState("");
  const s = data.summary;

  const topStops = useMemo(
    () => Object.entries(stops).filter(([, v]) => corp === "all" || v.corp === corp).sort((a, b) => b[1].r - a[1].r).slice(0, 10),
    [stops, corp]
  );
  const x = scaleLinear([0, topStops[0]?.[1].r || 1], [0, 100]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return routes.filter((r) => {
      if (sel.stop && !r.stops.includes(sel.stop)) return false;
      if (!needle) return true;
      return [r.code, r.from, r.to, ...r.stops.map((id) => names[id] || "")].some((t) => t.toLowerCase().includes(needle));
    });
  }, [routes, names, q, sel.stop]);

  const route = routes.find((r) => r.code === sel.route);
  const corridor = corp === "all" ? s.bus_corridor_km.DNCC + s.bus_corridor_km.DSCC : s.bus_corridor_km[corp];

  return (
    <>
      <h2>Bus routes</h2>
      <p className="lede">
        BRTA lists {s.bus.routes_listed} city bus routes. Drawn on the map they cover {fmt(corridor)} km of road in{" "}
        {corp === "all" ? "the two corporations" : CORP[corp].label}, and as many as {s.bus.max_routes_on_segment} share a single stretch.
      </p>

      <h3>Stoppages served by the most routes</h3>
      <div className="bars">
        {topStops.map(([id, v]) => (
          <button key={id} className={`bar-row one ${sel.stop === id ? "on" : ""}`} onClick={() => { select({ stop: sel.stop === id ? null : id, route: null }); setFocus({ center: v.p, zoom: 14 }); }}>
            <span className="bar-name">{v.n}</span>
            <span className="bar-line">
              <span className="bar-track"><span className="bar-fill" style={{ width: `${x(v.r)}%`, background: MODE.bus }} /></span>
              <span className="bar-val">{v.r}</span>
            </span>
          </button>
        ))}
      </div>

      <h3>Find a route</h3>
      <input className="search" type="search" placeholder="Route code or stoppage, for example Farmgate" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bus routes" />
      {sel.stop && (
        <p className="chip">
          Routes through {stops[sel.stop]?.n}
          <button onClick={() => select({ stop: null })} aria-label="Clear stoppage filter">Clear</button>
        </p>
      )}
      <ul className="routes" aria-label={`${list.length} routes`}>
        {list.map((r) => (
          <li key={r.code}>
            <button className={sel.route === r.code ? "on" : ""} aria-pressed={sel.route === r.code} onClick={() => select({ route: sel.route === r.code ? null : r.code })}>
              <span className="code">{r.code}</span>
              <span className="ends">{r.from} to {r.to}</span>
              <span className="km">{fmt(r.km, 1)} km</span>
            </button>
          </li>
        ))}
        {list.length === 0 && <li className="none">No route matches. Try a stoppage name such as Mirpur 10.</li>}
      </ul>
      {route && (
        <div className="detail">
          <strong>{route.code}: {route.stops.length} stoppages</strong>
          <p>{route.stops.map((id) => names[id]).join(", ")}</p>
          {route.partial && <p className="hint">Part of this route runs outside the map; only the stretch near the city is drawn.</p>}
        </div>
      )}

      <label className="check">
        <input type="checkbox" checked={!!sel.busStations} onChange={(e) => select({ busStations: e.target.checked })} />
        Show bus stations and counters from OpenStreetMap
      </label>

      <p className="source">
        Routes, stoppages and distances: BRTA Dhaka Metro bus fare chart effective 22 September 2026, as transcribed in the open
        dhaka-transit-navigator project. BRTA lists stoppages, not the path; the line between stoppages is the shortest way along main
        roads in OpenStreetMap, so treat it as approximate.
      </p>
    </>
  );
}
