import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Layer, Map as MapGL, Marker, NavigationControl, Source } from "@vis.gl/react-maplibre";
import type { MapRef } from "@vis.gl/react-maplibre";
import type { GeoJSONSource, LayerSpecification, MapLayerMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { Link, useNavigate, useParams } from "react-router-dom";
import { countryName } from "../../shared/constants/countries";
import { projectTypeLabel } from "../organization/constants";
import { MAP_STYLE } from "../map/constants";
import { UPCOMING_PROJECTS, findUpcomingProject } from "./mockData";
import { ORGANISATIONAL_SUPPORT_EUR, travelGrant } from "../explore/data/reference";
import type { Traveller, UpcomingProject } from "./types";
import { daysUntil, distanceKm, flag, formatDate, initials, relativeDays, spotsLeft } from "./utils";

// Frontend-only concept: participants "flying" from their home city to the project venue.

type LngLat = [number, number];
type FeatureCollection = {
  type: "FeatureCollection";
  features: {
    type: "Feature";
    properties: Record<string, unknown>;
    geometry: { type: "Point"; coordinates: LngLat } | { type: "LineString"; coordinates: LngLat[] };
  }[];
};

const FLIGHT_MS = 5200; // time for one plane to cross its arc
const PAUSE = 0.35; // extra fraction of a cycle the plane rests at the venue
const STATUS_COLOR: Record<Traveller["status"], string> = {
  confirmed: "#1f4e9c",
  booked: "#2f9e5b",
  pending: "#d97706",
};
const STATUS_LABEL: Record<Traveller["status"], string> = {
  confirmed: "Confirmed",
  booked: "Ticket booked",
  pending: "Pending",
};

// ── Geometry ─────────────────────────────────────────────────────

/** Quadratic bezier between two points, bowed sideways so short routes still read as "flights". */
function arcControl(from: LngLat, to: LngLat): LngLat {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const bow = 0.22;
  return [mx - dy * bow, my + dx * bow];
}

function pointOnArc(from: LngLat, ctrl: LngLat, to: LngLat, t: number): LngLat {
  const u = 1 - t;
  return [
    u * u * from[0] + 2 * u * t * ctrl[0] + t * t * to[0],
    u * u * from[1] + 2 * u * t * ctrl[1] + t * t * to[1],
  ];
}

function bearingOnArc(from: LngLat, ctrl: LngLat, to: LngLat, t: number) {
  const dx = 2 * (1 - t) * (ctrl[0] - from[0]) + 2 * t * (to[0] - ctrl[0]);
  const dy = 2 * (1 - t) * (ctrl[1] - from[1]) + 2 * t * (to[1] - ctrl[1]);
  const lat = pointOnArc(from, ctrl, to, t)[1];
  return (Math.atan2(dx * Math.cos((lat * Math.PI) / 180), dy) * 180) / Math.PI;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface Flight {
  traveller: Traveller;
  from: LngLat;
  ctrl: LngLat;
  to: LngLat;
  km: number;
  offset: number;
}

function buildFlights(project: UpcomingProject): Flight[] {
  return project.travellers.map((t, i) => ({
    traveller: t,
    from: t.home,
    ctrl: arcControl(t.home, project.venue),
    to: project.venue,
    km: Math.round(distanceKm(t.home, project.venue)),
    // golden-ratio stagger so planes never take off in lockstep
    offset: (i * 0.618) % 1,
  }));
}

function routesGeoJSON(flights: Flight[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: flights.map((f) => ({
      type: "Feature",
      properties: { id: f.traveller.id, status: f.traveller.status, color: STATUS_COLOR[f.traveller.status] },
      geometry: {
        type: "LineString",
        coordinates: Array.from({ length: 49 }, (_, i) => pointOnArc(f.from, f.ctrl, f.to, i / 48)),
      },
    })),
  };
}

function originsGeoJSON(flights: Flight[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: flights.map((f) => ({
      type: "Feature",
      properties: { id: f.traveller.id, color: STATUS_COLOR[f.traveller.status] },
      geometry: { type: "Point", coordinates: f.from },
    })),
  };
}

function planesGeoJSON(flights: Flight[], now: number): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: flights.map((f) => {
      const cycle = (now / FLIGHT_MS + f.offset) % (1 + PAUSE);
      const raw = Math.min(1, cycle);
      const t = easeInOut(raw);
      // fade in on take-off, fade out after landing
      const opacity = cycle > 1 ? Math.max(0, 1 - (cycle - 1) / 0.12) : Math.min(1, raw / 0.06);
      return {
        type: "Feature",
        properties: {
          id: f.traveller.id,
          bearing: bearingOnArc(f.from, f.ctrl, f.to, Math.min(0.999, Math.max(0.001, t))),
          opacity,
        },
        geometry: { type: "Point", coordinates: pointOnArc(f.from, f.ctrl, f.to, t) },
      };
    }),
  };
}

// ── Layers ───────────────────────────────────────────────────────

const routeLayer: LayerSpecification = {
  id: "routes",
  type: "line",
  source: "routes",
  filter: ["!=", ["get", "status"], "pending"],
  layout: { "line-cap": "round" },
  paint: { "line-color": ["get", "color"], "line-width": 1.6, "line-opacity": 0.45 },
};

const pendingRouteLayer: LayerSpecification = {
  id: "routes-pending",
  type: "line",
  source: "routes",
  filter: ["==", ["get", "status"], "pending"],
  paint: { "line-color": ["get", "color"], "line-width": 1.4, "line-opacity": 0.55, "line-dasharray": [2, 2] },
};

const highlightRouteLayer = (id: number | null): LayerSpecification => ({
  id: "routes-highlight",
  type: "line",
  source: "routes",
  filter: ["==", ["get", "id"], id ?? -1],
  layout: { "line-cap": "round" },
  paint: { "line-color": "#ffd617", "line-width": 4 },
});

const originLayer: LayerSpecification = {
  id: "origins",
  type: "circle",
  source: "origins",
  paint: {
    "circle-radius": 5,
    "circle-color": "#ffffff",
    "circle-stroke-color": ["get", "color"],
    "circle-stroke-width": 2.5,
  },
};

const planeLayer: LayerSpecification = {
  id: "planes",
  type: "symbol",
  source: "planes",
  layout: {
    "icon-image": "plane",
    "icon-size": 0.9,
    "icon-rotate": ["get", "bearing"],
    "icon-rotation-alignment": "map",
    "icon-allow-overlap": true,
    "icon-ignore-placement": true,
  },
  paint: { "icon-opacity": ["get", "opacity"] },
};

const PLANE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24">
  <path d="M12 1.5c.9 0 1.5 1 1.5 2.2v5.6l8 4.6v2.2l-8-2.4v4.6l2.4 1.8v1.7L12 20.8l-3.9 1V20l2.4-1.8v-4.6l-8 2.4v-2.2l8-4.6V3.7c0-1.2.6-2.2 1.5-2.2z"
    fill="#1f4e9c" stroke="#ffffff" stroke-width="1.1" stroke-linejoin="round"/>
</svg>`;

// ── Venue marker ─────────────────────────────────────────────────

function VenueMarker() {
  return (
    <div className="relative flex h-10 w-10 items-center justify-center">
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-eu-yellow opacity-60" />
      <span className="relative flex h-7 w-7 items-center justify-center rounded-full border-2 border-eu-blue bg-eu-yellow text-sm shadow-md">
        ★
      </span>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────

export default function FlightsMap() {
  const { id } = useParams();
  const navigate = useNavigate();
  const project = findUpcomingProject(Number(id));
  const mapRef = useRef<MapRef>(null);
  const [loaded, setLoaded] = useState(false);
  const [highlight, setHighlight] = useState<number | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);

  const flights = useMemo(() => (project ? buildFlights(project) : []), [project]);
  const routes = useMemo(() => routesGeoJSON(flights), [flights]);
  const origins = useMemo(() => originsGeoJSON(flights), [flights]);
  const initialPlanes = useMemo(() => planesGeoJSON(flights, 0), [flights]);

  // Animate planes by writing straight to the source — no React re-render per frame.
  useEffect(() => {
    if (!loaded) return;
    let frame = 0;
    const tick = (now: number) => {
      const src = mapRef.current?.getMap().getSource("planes") as GeoJSONSource | undefined;
      src?.setData(planesGeoJSON(flights, now));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [loaded, flights]);

  const fit = useCallback(() => {
    const map = mapRef.current;
    if (!map || !project) return;
    const pts = [project.venue, ...project.travellers.map((t) => t.home)];
    const lons = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    map.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: { top: 80, bottom: 60, left: 60, right: panelOpen ? 420 : 60 }, duration: 900, maxZoom: 6 },
    );
  }, [project, panelOpen]);

  useEffect(() => {
    if (loaded) fit();
  }, [loaded, fit]);

  const onLoad = () => {
    const map = mapRef.current?.getMap();
    if (!map) return;
    const img = new Image(48, 48);
    img.onload = () => {
      if (!map.hasImage("plane")) map.addImage("plane", img, { pixelRatio: 2 });
      setLoaded(true);
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(PLANE_SVG)}`;
  };

  const onMapClick = (e: MapLayerMouseEvent) => {
    const f = e.features?.[0];
    setHighlight(f ? Number(f.properties?.id) : null);
  };

  if (!project) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3">
        <p className="muted">This project could not be found.</p>
        <Link to="/app/upcoming" className="btn px-4 py-1.5 text-sm">Back to upcoming projects</Link>
      </div>
    );
  }

  const totalKm = flights.reduce((n, f) => n + f.km, 0);
  const travelBudget = flights.reduce((n, f) => n + travelGrant(f.km, false), 0);
  const countries = new Set(project.travellers.map((t) => t.home_country));
  const left = spotsLeft(project);
  const byCountry = Array.from(
    flights.reduce((m, f) => m.set(f.traveller.home_country, [...(m.get(f.traveller.home_country) ?? []), f]), new Map<string, Flight[]>()),
  ).sort((a, b) => b[1].length - a[1].length);
  const highlighted = flights.find((f) => f.traveller.id === highlight);

  return (
    <div className="relative h-dvh w-full overflow-hidden">
      {/* Top-left: back + project switcher */}
      <div className="absolute top-3 left-14 z-10 flex items-center gap-2">
        <Link to="/app/upcoming" className="rounded-full bg-white/95 px-3 py-1.5 text-sm font-medium text-eu-blue shadow-md backdrop-blur-sm hover:bg-white">
          ← Upcoming
        </Link>
        <select
          value={project.id}
          onChange={(e) => {
            setHighlight(null);
            navigate(`/app/upcoming/${e.target.value}/flights`);
          }}
          className="mt-0 w-auto max-w-72 rounded-full border-0 bg-white/95 px-3 py-1.5 text-sm shadow-md"
        >
          {UPCOMING_PROJECTS.map((p) => (
            <option key={p.id} value={p.id}>
              {flag(p.venue_country)} {p.venue_city} — {p.title}
            </option>
          ))}
        </select>
      </div>

      {/* Highlighted route chip */}
      {highlighted && (
        <div className="absolute bottom-8 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white/95 px-4 py-2 text-sm shadow-md backdrop-blur-sm">
          ✈ <strong>{highlighted.traveller.name}</strong> · {flag(highlighted.traveller.home_country)}{" "}
          {highlighted.traveller.home_city} → {project.venue_city} ·{" "}
          <span className="muted">{highlighted.km.toLocaleString()} km · ≈ €{travelGrant(highlighted.km, false)} travel support</span>
          <Link to={`/app/explore/participants/${highlighted.traveller.id}`} className="ml-2 font-medium text-eu-blue">
            Profile →
          </Link>
          <button onClick={() => setHighlight(null)} className="ml-2 cursor-pointer border-0 bg-transparent text-gray-400 hover:text-gray-700">✕</button>
        </div>
      )}

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-8 left-3 z-10 rounded-lg bg-white/90 px-3 py-2 text-xs text-gray-700 shadow-md backdrop-blur-sm">
        {(Object.keys(STATUS_COLOR) as Traveller["status"][]).map((s) => (
          <div key={s} className="flex items-center gap-2 py-0.5">
            <span
              className="inline-block w-5 border-t-2"
              style={{ borderColor: STATUS_COLOR[s], borderStyle: s === "pending" ? "dashed" : "solid" }}
            />
            {STATUS_LABEL[s]}
          </div>
        ))}
        <div className="flex items-center gap-2 py-0.5">
          <span className="inline-block h-3 w-3 rounded-full border-2 border-eu-blue bg-eu-yellow" /> Project venue
        </div>
      </div>

      {/* Side panel */}
      <aside
        className={`absolute top-3 right-14 bottom-3 z-10 flex w-[360px] max-w-[calc(100vw-5rem)] flex-col overflow-hidden rounded-xl bg-white/97 shadow-xl backdrop-blur-sm transition-transform duration-300 ${
          panelOpen ? "translate-x-0" : "translate-x-[calc(100%+4rem)]"
        }`}
      >
        <div className="bg-eu-blue px-5 py-4 text-white">
          <p className="m-0 text-xs tracking-wide text-white/70 uppercase">
            {project.key_action} · {projectTypeLabel(project.project_type)}
          </p>
          <h2 className="mt-1 mb-1 text-lg leading-snug text-white">{project.title}</h2>
          <p className="m-0 text-sm text-white/85">
            {flag(project.venue_country)} {project.venue_city}, {countryName(project.venue_country)}
          </p>
          <p className="m-0 text-sm text-white/85">
            {formatDate(project.starts_on)} → {formatDate(project.ends_on)} · starts {relativeDays(daysUntil(project.starts_on))}
          </p>
          <Link to={`/app/explore/organizations/${project.host_id}`} className="mt-1 inline-block text-sm font-medium text-eu-yellow hover:underline">
            Hosted by {project.host_organization} →
          </Link>
        </div>

        <div className="grid grid-cols-3 border-b border-gray-100 text-center">
          <PanelStat value={project.travellers.length} label="travelling" />
          <PanelStat value={countries.size} label="countries" />
          <PanelStat value={`${Math.round(totalKm / 1000)}k`} label="km combined" />
        </div>
        <p className="m-0 border-b border-gray-100 px-4 py-2 text-[11px] text-gray-500" title="Indicative KA152-YOU unit costs: distance band per participant + organisational support">
          Budget estimate: ≈ <strong className="text-gray-700">€{travelBudget.toLocaleString()}</strong> travel support +{" "}
          <strong className="text-gray-700">€{(project.travellers.length * ORGANISATIONAL_SUPPORT_EUR).toLocaleString()}</strong> organisational support
        </p>

        {left > 0 && (
          <div className={`mx-4 mt-3 rounded-lg px-3 py-2 text-sm ${project.urgent_until ? "bg-red-50 text-red-800" : "bg-blue-50 text-eu-blue"}`}>
            <strong>{left} seat{left !== 1 ? "s" : ""} still free</strong>
            {project.urgent_until && <> · fill by {formatDate(project.urgent_until)}</>}
            {project.needed_from && (
              <div className="mt-0.5 text-xs">Looking for: {project.needed_from.map((c) => `${flag(c)} ${countryName(c)}`).join(", ")}</div>
            )}
            <button className={`btn mt-2 w-full py-1.5 text-xs ${project.urgent_until ? "danger" : ""}`}>
              Join this flight map ✈
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {byCountry.map(([cc, list]) => (
            <div key={cc} className="mb-3">
              <p className="mb-1 flex items-center justify-between text-xs font-semibold tracking-wide text-gray-500 uppercase">
                <span>{flag(cc)} {countryName(cc)}</span>
                <span>{list.length}</span>
              </p>
              <ul className="clean">
                {list.map((f) => (
                  <li key={f.traveller.id}>
                    <div
                      role="button"
                      tabIndex={0}
                      onMouseEnter={() => setHighlight(f.traveller.id)}
                      onClick={() => setHighlight(f.traveller.id)}
                      onKeyDown={(e) => e.key === "Enter" && setHighlight(f.traveller.id)}
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-md border-0 px-2 py-1.5 text-left ${
                        highlight === f.traveller.id ? "bg-eu-yellow/30" : "bg-transparent hover:bg-gray-50"
                      }`}
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                        style={{ background: STATUS_COLOR[f.traveller.status] }}
                      >
                        {initials(f.traveller.name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-800">{f.traveller.name}</span>
                        <span className="block truncate text-xs text-gray-500">
                          {f.traveller.home_city} · {f.km.toLocaleString()} km
                        </span>
                      </span>
                      <span className="text-[10px] font-semibold" style={{ color: STATUS_COLOR[f.traveller.status] }}>
                        {STATUS_LABEL[f.traveller.status]}
                      </span>
                      <Link
                        to={`/app/explore/participants/${f.traveller.id}`}
                        onClick={(e) => e.stopPropagation()}
                        title="Open profile"
                        className="rounded px-1 text-gray-400 hover:bg-gray-100 hover:text-eu-blue"
                      >
                        ›
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </aside>

      <button
        onClick={() => setPanelOpen((o) => !o)}
        className="absolute top-14 right-3 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 text-eu-blue shadow-md hover:bg-white"
        title={panelOpen ? "Hide travellers" : "Show travellers"}
      >
        {panelOpen ? "›" : "‹"}
      </button>

      <MapGL
        ref={mapRef}
        initialViewState={{ longitude: project.venue[0], latitude: project.venue[1], zoom: 3.5 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={MAP_STYLE}
        projection="globe"
        minZoom={2}
        maxZoom={8}
        onLoad={onLoad}
        interactiveLayerIds={loaded ? ["origins", "routes", "routes-pending"] : []}
        onClick={onMapClick}
        cursor={highlight ? "pointer" : undefined}
      >
        <NavigationControl position="top-left" />
        {loaded && (
          <>
            <Source id="routes" type="geojson" data={routes}>
              <Layer {...routeLayer} />
              <Layer {...pendingRouteLayer} />
              <Layer {...highlightRouteLayer(highlight)} />
            </Source>
            <Source id="origins" type="geojson" data={origins}>
              <Layer {...originLayer} />
            </Source>
            <Source id="planes" type="geojson" data={initialPlanes}>
              <Layer {...planeLayer} />
            </Source>
          </>
        )}
        <Marker longitude={project.venue[0]} latitude={project.venue[1]} anchor="center">
          <VenueMarker />
        </Marker>
      </MapGL>
    </div>
  );
}

function PanelStat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="py-3">
      <div className="text-lg leading-tight font-bold text-eu-blue">{value}</div>
      <div className="text-[11px] text-gray-500">{label}</div>
    </div>
  );
}
