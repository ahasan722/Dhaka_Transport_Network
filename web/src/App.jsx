import React, { useEffect, useMemo, useState } from "react";
import MapView from "./MapView.jsx";
import RoadsPanel from "./panels/RoadsPanel.jsx";
import MetroPanel from "./panels/MetroPanel.jsx";
import BusPanel from "./panels/BusPanel.jsx";
import StandsPanel from "./panels/StandsPanel.jsx";
import RailPanel from "./panels/RailPanel.jsx";
import JamPanel from "./panels/JamPanel.jsx";
import OverviewPanel from "./panels/OverviewPanel.jsx";
import CommutePanel from "./panels/CommutePanel.jsx";
import HubsPanel from "./panels/HubsPanel.jsx";
import About from "./About.jsx";
import { VIEWS, distanceM } from "./theme.js";
import { TOMTOM_KEY } from "./config.js";

const FILES = {
  summary: "summary.json",
  metro: "metro.json",
  bus: "bus_routes.json",
  jam: "jam.json",
  stands: "pt_stand.json",
  railStations: "pt_rail_station.json",
  ghats: "pt_ghat.json",
  hubs: "hubs.json",
  thanas: "thanas.json",
  commute: "commute.json",
};

function readHash() {
  const h = new URLSearchParams(window.location.hash.slice(1));
  const view = VIEWS.some((v) => v.id === h.get("view")) ? h.get("view") : "overview";
  const corp = ["DNCC", "DSCC"].includes(h.get("area")) ? h.get("area") : "all";
  return { view, corp };
}

export default function App() {
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [{ view, corp }, setNav] = useState(readHash);
  const [sel, setSel] = useState({});          // per-view selection
  const [focus, setFocus] = useState(null);    // { center, zoom } request for the map
  const [about, setAbout] = useState(false);
  const [race, setRace] = useState(null);      // minutes elapsed in the commute comparison

  useEffect(() => {
    Promise.all(
      Object.entries(FILES).map(([k, f]) =>
        fetch(`data/${f}`).then((r) => {
          if (!r.ok) throw new Error(f);
          return r.json().then((j) => [k, j]);
        })
      )
    )
      .then((pairs) => setData(Object.fromEntries(pairs)))
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    p.set("view", view);
    if (corp !== "all") p.set("area", corp);
    window.history.replaceState(null, "", `#${p.toString()}`);
  }, [view, corp]);

  // Bus routes with a stoppage within 400 m of each metro station.
  const metroLinks = useMemo(() => {
    if (!data) return {};
    const byStop = {};
    data.bus.routes.forEach((r) => r.stops.forEach((s) => (byStop[s] ||= new Set()).add(r.code)));
    const out = {};
    data.metro.stations.forEach((st) => {
      const codes = new Set();
      Object.entries(data.bus.stops).forEach(([id, s]) => {
        if (distanceM(st.p, s.p) <= 400) (byStop[id] || []).forEach((c) => codes.add(c));
      });
      out[st.name] = codes.size;
    });
    return out;
  }, [data]);

  const setView = (v) => setNav((n) => ({ ...n, view: v }));
  const setCorp = (c) => setNav((n) => ({ ...n, corp: c }));
  const select = (patch) => setSel((s) => ({ ...s, ...patch }));
  const current = VIEWS.find((v) => v.id === view);

  const panelProps = { data, corp, sel, select, setFocus, metroLinks, race, setRace };
  const Panel = { overview: OverviewPanel, commute: CommutePanel, hubs: HubsPanel, roads: RoadsPanel, metro: MetroPanel, bus: BusPanel, stands: StandsPanel, rail: RailPanel, jam: JamPanel }[view];

  return (
    <div className="app" style={{ "--accent": current.color }}>
      <header className="top">
        <h1>Dhaka Transport Network</h1>
        <div className="seg" role="group" aria-label="City corporation">
          {[["all", "Both corporations"], ["DNCC", "Dhaka North"], ["DSCC", "Dhaka South"]].map(([id, label]) => (
            <button key={id} className={corp === id ? "on" : ""} aria-pressed={corp === id} onClick={() => setCorp(id)}>
              {label}
            </button>
          ))}
        </div>
        <button className="link" onClick={() => setAbout(true)}>Data and method</button>
      </header>

      <nav className="views" aria-label="Views">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            className={view === v.id ? "on" : ""}
            aria-current={view === v.id ? "page" : undefined}
            style={{ "--c": v.color }}
            onClick={() => setView(v.id)}
          >
            <span className="swatch" />
            {v.label}
          </button>
        ))}
      </nav>

      <main className="map-wrap">
        <MapView view={view} corp={corp} sel={sel} select={select} focus={focus} data={data} race={race} tomtomKey={TOMTOM_KEY} />
      </main>

      <aside className="panel" aria-live="polite">
        {failed && <p className="note">The data files could not be loaded. Reload the page to try again.</p>}
        {!data && !failed && <p className="note">Loading the network…</p>}
        {data && <div className="panel-body" key={view}><Panel {...panelProps} /></div>}
      </aside>

      {about && <About onClose={() => setAbout(false)} osmDate={data?.summary.osm_date} />}
    </div>
  );
}
