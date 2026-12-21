import React, { useEffect, useRef, useState } from "react";
import { MODE, MODE_SHARE, TRIP, fmt } from "../theme.js";

const SPEED = 3; // minutes of travel shown per second
const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function CommutePanel({ data, race, setRace }) {
  const [run, setRun] = useState(0);
  const raf = useRef(0);

  useEffect(() => {
    if (still) { setRace(TRIP.roadMin); return undefined; }
    const t0 = performance.now();
    let last = 0;
    const tick = (now) => {
      const m = Math.min(((now - t0) / 1000) * SPEED, TRIP.roadMin);
      if (now - last > 60 || m === TRIP.roadMin) { last = now; setRace(m); }
      if (m < TRIP.roadMin) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [run, setRace]);
  useEffect(() => () => setRace(null), [setRace]);

  const t = race ?? 0;
  const rows = [
    { label: "By metro", min: TRIP.metroMin, color: MODE.metro },
    { label: "By road", min: TRIP.roadMin, color: MODE.bus },
  ];
  const max = Math.max(...MODE_SHARE.map((m) => m.pct));

  return (
    <>
      <h2>Commute time</h2>
      <p className="lede">
        Uttara North to Motijheel takes {TRIP.metroMin} minutes by metro with all 16 stations. The same trip by road averaged{" "}
        {TRIP.roadMin} minutes in the project documents.
      </p>

      <h3>Uttara North to Motijheel</h3>
      <div className="race" aria-label={`Metro ${TRIP.metroMin} minutes, road ${TRIP.roadMin} minutes`}>
        {rows.map((r) => {
          const f = Math.min(t / r.min, 1);
          return (
            <div className="race-row" key={r.label}>
              <span className="race-name">{r.label}</span>
              <span className="race-track">
                <span className="race-fill" style={{ width: `${f * 100}%`, background: r.color }} />
                <span className="race-dot" style={{ left: `${f * 100}%`, background: r.color }} />
              </span>
              <span className="race-val">{f >= 1 ? `${r.min} min` : `${fmt(Math.min(t, r.min))} min`}</span>
            </div>
          );
        })}
        <p className="race-clock">
          <span>{fmt(t)} minutes after leaving Uttara North</span>
          <button className="link" onClick={() => setRun((n) => n + 1)}>Play again</button>
        </p>
      </div>
      <p className="hint">One second of animation is {SPEED} minutes of travel. The road marker follows a {fmt(data.commute.road_km, 1)} km path along main roads.</p>

      <h3>How trips in Dhaka were made, 2009</h3>
      <div className="bars">
        {MODE_SHARE.map((m) => (
          <div className="bar-row one static" key={m.mode}>
            <span className="bar-name">{m.mode}</span>
            <span className="bar-line">
              <span className="bar-track"><span className="bar-fill" style={{ width: `${(m.pct / max) * 100}%`, background: m.color }} /></span>
              <span className="bar-val">{fmt(m.pct, 1)}%</span>
            </span>
          </div>
        ))}
      </div>
      <p className="hint">Share of all trips by main mode, household survey taken before the metro opened.</p>

      <h3>Metro service, Sunday to Thursday</h3>
      <table className="facts">
        <thead><tr><th /><th>First</th><th>Last</th></tr></thead>
        <tbody>
          <tr><td>From Uttara North</td><td>6:30 am</td><td>9:50 pm</td></tr>
          <tr><td>From Motijheel</td><td>7:15 am</td><td>10:30 pm</td></tr>
        </tbody>
      </table>

      <p className="source">
        Metro run time with all stations:{" "}
        <a href="https://www.dhakatribune.com/bangladesh/dhaka/330055/metro-rail-new-agargaon-motijheel-route-cut" target="_blank" rel="noreferrer">Dhaka Tribune</a>.
        Road time from the MRT Line 6 project documents, reported by{" "}
        <a href="https://www.tbsnews.net/node/731022" target="_blank" rel="noreferrer">The Business Standard</a>. Trip shares: JICA report, phase I, 2009, published in the{" "}
        <a href="https://dtca.portal.gov.bd/site/page/ace76617-c61e-4e60-86ee-8d64b81f6fba/-/[front]" target="_blank" rel="noreferrer">DTCA FAQ</a>.
        Timetable: DMTCL schedule as reported by{" "}
        <a href="https://www.jagonews24.com/en/feature/news/99146" target="_blank" rel="noreferrer">Jagonews24</a>, December 2026.
      </p>
    </>
  );
}
