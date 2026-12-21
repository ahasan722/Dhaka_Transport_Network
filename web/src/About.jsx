import React, { useEffect, useRef } from "react";

export default function About({ onClose, osmDate }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus();
    const esc = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label="Data and method" tabIndex="-1" ref={ref} onClick={(e) => e.stopPropagation()}>
        <button className="link close" onClick={onClose}>Close</button>
        <h2>Data and method</h2>
        <p>
          This dashboard puts the transport network of Dhaka North and Dhaka South City Corporations on one map. It is an independent
          learning project and not an official product of any agency.
        </p>
        <h3>Sources</h3>
        <dl>
          <dt>Roads, metro, rail, stands, ghats, water</dt>
          <dd>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors, Geofabrik
            Bangladesh extract{osmDate ? ` of ${osmDate}` : ""}. Open Database License.
          </dd>
          <dt>City corporation outlines</dt>
          <dd>
            Built by joining thana polygons from <a href="https://www.geoboundaries.org" target="_blank" rel="noreferrer">geoBoundaries</a> (BBS
            and OCHA, CC BY 4.0, 2011 census geography): 20 thanas for Dhaka North, 21 for Dhaka South. Thana and ward limits do not
            match exactly, so the outlines are approximate. Dhaka Cantonment lies inside the northern outline.
          </dd>
          <dt>Bus routes</dt>
          <dd>
            BRTA Dhaka Metro bus fare chart, effective 22 September 2026: 111 routes with stoppages and distances, as transcribed in{" "}
            <a href="https://github.com/gnShawon-git/dhaka-transit-navigator" target="_blank" rel="noreferrer">dhaka-transit-navigator</a>.
          </dd>
          <dt>Traffic volume at intersections</dt>
          <dd>
            JICA, Dhaka Urban Transport Network Development Study (DHUTS), final report, table 23.2-1. The report was published in 2010; the table does not state the year of the counts.
          </dd>
          <dt>Commute time and trip shares</dt>
          <dd>
            Metro run time of 38 minutes and the 10-minute spacing used for the moving trains: Dhaka Tribune, November 2023. Road time
            of 105 minutes: MRT Line 6 project documents as reported by The Business Standard. Trip shares by mode: JICA report,
            phase I, 2009, as published by DTCA.
          </dd>
          <dt>Congestion spread</dt>
          <dd>
            Sarker, Sakib and Nower (2025), Identification of Traffic Bottlenecks in Central Dhaka Through Spreading Graph-Based
            Congestion Analysis, VEHITS 2025.
          </dd>
        </dl>
        <h3>How the numbers are made</h3>
        <ul>
          <li>Road length is measured along mapped centre lines inside each outline. A divided road counts once per carriageway.</li>
          <li>
            A bus route is drawn as the shortest path along main roads between its listed stoppages. For 8 in 10 routes the drawn length
            is between 85% and 128% of the BRTA distance.
          </li>
          <li>Bus routes at a metro station are BRTA routes with a stoppage within 400 m of the station.</li>
          <li>Counts of stands, ghats and crossings are what is mapped in OpenStreetMap and can miss places on the ground.</li>
        </ul>
        <p className="source">Abid Hasan, 2026. Code and data pipeline: <a href="https://github.com/ahasan722/Dhaka_Transport_Network" target="_blank" rel="noreferrer">GitHub</a>.</p>
      </div>
    </div>
  );
}
