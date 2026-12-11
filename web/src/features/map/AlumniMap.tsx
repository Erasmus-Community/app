import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Map as MapGL,
  Marker,
  Popup,
  NavigationControl,
} from "@vis.gl/react-maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { useAuth } from "../../App";
import { COUNTRIES, countryName } from "../../shared/constants/countries";
import { KEY_ACTIONS, PROJECT_TYPES, projectTypeLabel } from "../organization/constants";
import { MAP_STYLE } from "./constants";
import { COUNTRY_CENTROIDS } from "./countryCentroids";
import type { AlumniPin, MapFilters, PinCluster, VenuePin, VenueParticipant } from "./types";

// ── Pin SVGs ─────────────────────────────────────────────────────

/** Teardrop — marks a person's current location */
function LocationPinSvg({
  fill,
  stroke,
  size = 28,
}: {
  fill: string;
  stroke: string;
  size?: number;
}) {
  const h = Math.round(size * 1.3125);
  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 32 42"
      xmlns="http://www.w3.org/2000/svg"
      className="cursor-pointer drop-shadow-sm"
    >
      <path
        d="M16 0C7.16 0 0 7.16 0 16c0 12 16 26 16 26s16-14 16-26C32 7.16 24.84 0 16 0z"
        fill={fill}
        stroke={stroke}
        strokeWidth="2"
      />
      <circle cx="16" cy="16" r="7" fill={stroke} />
    </svg>
  );
}

/** Diamond flag — marks a project venue country */
function VenuePinSvg({ isMe, size = 22 }: { isMe: boolean; size?: number }) {
  // Diamond shape with a small dot in the centre
  const s = size;
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      className="cursor-pointer drop-shadow-sm"
    >
      <rect
        x="12"
        y="1"
        width="15"
        height="15"
        rx="2"
        transform="rotate(45 12 12)"
        fill={isMe ? "#ffd617" : "#ffffff"}
        stroke="#1f4e9c"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="3" fill="#1f4e9c" />
    </svg>
  );
}

// ── Overlay action buttons ───────────────────────────────────────

interface MapAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

function MapOverlayActions({
  actions,
  onDismiss,
}: {
  actions: MapAction[];
  onDismiss: (id: string) => void;
}) {
  if (actions.length === 0) return null;
  return (
    <div className="pointer-events-none absolute top-4 left-1/2 z-10 flex -translate-x-1/2 flex-wrap justify-center gap-2">
      {actions.map((action) => (
        <div
          key={action.id}
          className="pointer-events-auto flex items-center gap-1 rounded-full bg-white/90 shadow-md backdrop-blur-sm"
        >
          <button
            onClick={action.onClick}
            className="flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-3 py-1.5 text-sm font-medium text-gray-800 transition-colors hover:bg-gray-100"
          >
            {action.icon}
            {action.label}
          </button>
          <button
            onClick={() => onDismiss(action.id)}
            aria-label={`Dismiss ${action.label}`}
            className="mr-1 flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent text-gray-400 transition-colors hover:bg-gray-200 hover:text-gray-700"
          >
            <svg
              width="8"
              height="8"
              viewBox="0 0 8 8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M1 1l6 6M7 1L1 7"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

// ── Legend ───────────────────────────────────────────────────────

function MapLegend() {
  return (
    <div className="pointer-events-none absolute bottom-8 left-3 z-10 rounded-lg bg-white/90 px-3 py-2 shadow-md backdrop-blur-sm">
      <div className="flex items-center gap-2 text-xs text-gray-700">
        <LocationPinSvg fill="#1f4e9c" stroke="#ffffff" size={16} />
        <span>Current location</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2 text-xs text-gray-700">
        <VenuePinSvg isMe={false} size={16} />
        <span>Project venue</span>
      </div>
      <div className="mt-1.5 flex items-center gap-2 text-xs text-gray-700">
        <span
          className="flex items-center justify-center rounded-full text-[9px] font-semibold text-white"
          style={{ width: 16, height: 16, background: "#1f4e9c" }}
        >
          9
        </span>
        <span>Group — click to zoom</span>
      </div>
    </div>
  );
}

// ── Filter panel ─────────────────────────────────────────────────

const EMPTY_FILTERS: MapFilters = {
  q: "",
  country: "",
  organizationId: "",
  projectType: "",
  keyAction: "",
};

const countActiveFilters = (f: MapFilters) =>
  [f.q.trim(), f.country, f.organizationId, f.projectType, f.keyAction].filter(Boolean).length;

function MapFilterPanel({
  filters,
  onChange,
  organizations,
  matchCount,
  onClose,
}: {
  filters: MapFilters;
  onChange: (filters: MapFilters) => void;
  organizations: { id: number; name: string }[];
  matchCount: number;
  onClose: () => void;
}) {
  const set = (field: keyof MapFilters) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      onChange({ ...filters, [field]: e.target.value });

  const selectClass =
    "w-full rounded border border-gray-200 bg-white px-2 py-1 text-sm";

  return (
    <div className="absolute top-14 right-3 z-10 w-64 rounded-lg bg-white/95 p-3 shadow-md backdrop-blur-sm">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-semibold text-gray-800">Filter the map</span>
        <button
          onClick={onClose}
          aria-label="Close filters"
          className="cursor-pointer border-0 bg-transparent text-gray-400 hover:text-gray-700"
        >
          <svg width="12" height="12" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M1 1l12 12M13 1L1 13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      <div className="space-y-2">
        <input
          type="text"
          value={filters.q}
          onChange={set("q")}
          placeholder="Search by name…"
          className={selectClass}
        />
        <select value={filters.country} onChange={set("country")} className={selectClass}>
          <option value="">Lives in — any country</option>
          {COUNTRIES.map(([code, name]) => (
            <option key={code} value={code}>{name}</option>
          ))}
        </select>
        <select value={filters.organizationId} onChange={set("organizationId")} className={selectClass}>
          <option value="">Any organization</option>
          {organizations.map((o) => (
            <option key={o.id} value={String(o.id)}>{o.name}</option>
          ))}
        </select>
        <select value={filters.projectType} onChange={set("projectType")} className={selectClass}>
          <option value="">Any project type</option>
          {PROJECT_TYPES.map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select value={filters.keyAction} onChange={set("keyAction")} className={selectClass}>
          <option value="">Any key action</option>
          {KEY_ACTIONS.map((k) => (
            <option key={k} value={k}>{k}</option>
          ))}
        </select>
      </div>
      <div className="mt-2 flex items-center justify-between">
        <span className="muted text-xs">{matchCount} pin{matchCount !== 1 ? "s" : ""} shown</span>
        {countActiveFilters(filters) > 0 && (
          <button
            onClick={() => onChange(EMPTY_FILTERS)}
            className="cursor-pointer border-0 bg-transparent p-0 text-xs font-medium text-eu-blue hover:underline"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────

function applyFilters(pins: AlumniPin[], filters: MapFilters): AlumniPin[] {
  const q = filters.q.trim().toLowerCase();
  return pins.filter((pin) => {
    if (q && !pin.name.toLowerCase().includes(q)) return false;
    if (filters.country && pin.current_country !== filters.country) return false;
    if (filters.organizationId && String(pin.organization.id) !== filters.organizationId) return false;
    if (filters.projectType && !pin.projects.some((p) => p.project_type === filters.projectType)) return false;
    if (filters.keyAction && !pin.projects.some((p) => p.key_action === filters.keyAction)) return false;
    return true;
  });
}

/** Grid-based clustering: groups pins into cells sized by zoom level. */
function clusterPins(pins: AlumniPin[], zoom: number): PinCluster[] {
  const cellSize = 24 / Math.pow(2, zoom); // degrees per cell
  const cells = new Map<string, AlumniPin[]>();

  for (const pin of pins) {
    const key = `${Math.floor(pin.latitude / cellSize)}:${Math.floor(pin.longitude / cellSize)}`;
    const cell = cells.get(key);
    if (cell) cell.push(pin);
    else cells.set(key, [pin]);
  }

  return Array.from(cells.entries()).map(([key, cellPins]) => ({
    key: `cluster-${key}`,
    latitude: cellPins.reduce((sum, p) => sum + p.latitude, 0) / cellPins.length,
    longitude: cellPins.reduce((sum, p) => sum + p.longitude, 0) / cellPins.length,
    pins: cellPins,
  }));
}

/** Build one VenuePin per distinct venue country, aggregating all participants. */
function buildVenuePins(pins: AlumniPin[]): VenuePin[] {
  // country → { coords, participants map }
  const byCountry = new Map<string, { coords: [number, number]; participantsMap: Map<number, VenueParticipant> }>();

  for (const pin of pins) {
    for (const project of pin.projects) {
      if (!project.venue_country) continue;
      const coords = COUNTRY_CENTROIDS[project.venue_country];
      if (!coords) continue;

      if (!byCountry.has(project.venue_country)) {
        byCountry.set(project.venue_country, { coords, participantsMap: new Map() });
      }
      const entry = byCountry.get(project.venue_country)!;

      const existing = entry.participantsMap.get(pin.id);
      if (existing) {
        existing.projects.push(project);
      } else {
        entry.participantsMap.set(pin.id, {
          id: pin.id,
          name: pin.name,
          organization: pin.organization,
          is_me: pin.is_me,
          projects: [project],
        });
      }
    }
  }

  return Array.from(byCountry.entries()).map(([country, { coords, participantsMap }]) => ({
    key: `venue-${country}`,
    latitude: coords[1],
    longitude: coords[0],
    country,
    participants: Array.from(participantsMap.values()),
  }));
}

// ── Main component ───────────────────────────────────────────────

export default function AlumniMap() {
  const { me } = useAuth();
  const mapRef = useRef<{
    flyTo: (opts: {
      center: [number, number];
      zoom: number;
      duration: number;
    }) => void;
  } | null>(null);
  const [pins, setPins] = useState<AlumniPin[]>([]);
  const [selectedPin, setSelectedPin] = useState<AlumniPin | null>(null);
  // Highlight participants who went to a venue country
  const [venueFilter, setVenueFilter] = useState<{ country: string; ids: Set<number> } | null>(null);
  // Highlight venue pins for a single participant
  const [participantFilter, setParticipantFilter] = useState<{ id: number; name: string; venueKeys: Set<string> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [dismissedActions, setDismissedActions] = useState<Set<string>>(
    new Set(),
  );
  const [filters, setFilters] = useState<MapFilters>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [zoom, setZoom] = useState(3.5);

  const loadPins = async () => {
    setLoading(true);
    try {
      const data = await apiClient.get<AlumniPin[]>("/api/v1/alumni_map");
      setPins(data);
    } catch {
      setPins([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPins();
  }, []);

  const filteredPins = useMemo(() => applyFilters(pins, filters), [pins, filters]);
  const venuePins = useMemo(() => buildVenuePins(filteredPins), [filteredPins]);

  const organizations = useMemo(() => {
    const map = new Map<number, string>();
    for (const pin of pins) map.set(pin.organization.id, pin.organization.name);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [pins]);

  // Cluster only in the default browsing mode — filters that highlight
  // individual pins need them rendered separately.
  const clusteringActive = !venueFilter && !participantFilter && zoom < 6;
  const clusters = useMemo(
    () => (clusteringActive ? clusterPins(filteredPins, zoom) : null),
    [clusteringActive, filteredPins, zoom],
  );
  const singlePins = clusters
    ? clusters.filter((c) => c.pins.length === 1).map((c) => c.pins[0])
    : filteredPins;
  const multiClusters = clusters ? clusters.filter((c) => c.pins.length > 1) : [];

  const flyTo = useCallback((lng: number, lat: number, zoom = 5) => {
    mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 1000 });
  }, []);

  const handleLocationClick = useCallback(
    (pin: AlumniPin) => {
      setSelectedPin(pin);
      // Keep venueFilter alive so the popup can highlight the relevant projects
      flyTo(pin.longitude, pin.latitude, 6);
    },
    [flyTo],
  );

  const handleVenueClick = useCallback(
    (vp: VenuePin) => {
      setSelectedPin(null);
      setParticipantFilter(null);
      setVenueFilter({
        country: vp.country,
        ids: new Set(vp.participants.map((p) => p.id)),
      });
      flyTo(vp.longitude, vp.latitude, 4);
    },
    [flyTo],
  );

  const handleShowVenues = useCallback(
    (pin: AlumniPin) => {
      const venueKeys = new Set(
        pin.projects
          .filter((p) => p.venue_country && COUNTRY_CENTROIDS[p.venue_country])
          .map((p) => `venue-${p.venue_country}`)
      );
      setSelectedPin(null);
      setVenueFilter(null);
      setParticipantFilter({ id: pin.id, name: pin.name, venueKeys });
    },
    [],
  );

  const dismissAction = useCallback((id: string) => {
    setDismissedActions((prev) => new Set([...prev, id]));
  }, []);

  const flyToMyPin = useCallback(() => {
    const myPin = pins.find((p) => p.is_me);
    if (myPin) {
      setSelectedPin(myPin);
      setVenueFilter(null);
      setParticipantFilter(null);
      flyTo(myPin.longitude, myPin.latitude, 6);
    }
  }, [pins, flyTo]);

  const activeFilterCount = countActiveFilters(filters);

  const allActions: MapAction[] = [
    {
      id: "filters",
      label: activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters",
      icon: (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M3 5h18M6 12h12M10 19h4" stroke="#1f4e9c" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ),
      onClick: () => setShowFilters((v) => !v),
    },
    ...(me && pins.some((p) => p.is_me)
      ? [
          {
            id: "find-me",
            label: "Find me",
            icon: (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="12" cy="10" r="4" stroke="#1f4e9c" strokeWidth="2" />
                <path
                  d="M12 2v2M12 18v2M2 10h2M18 10h2"
                  stroke="#1f4e9c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M12 14c-4 0-7 2-7 4v1h14v-1c0-2-3-4-7-4z"
                  fill="#1f4e9c"
                />
              </svg>
            ),
            onClick: flyToMyPin,
          },
        ]
      : []),
    {
      id: "refresh",
      label: "Refresh",
      icon: (
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 12a8 8 0 018-8 8 8 0 016.32 3.09L21 10M20 12a8 8 0 01-8 8 8 8 0 01-6.32-3.09L3 14"
            stroke="#1f4e9c"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M21 6v4h-4M3 18v-4h4"
            stroke="#1f4e9c"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ),
      onClick: loadPins,
    },
    ...(!me
      ? [
          {
            id: "sign-up",
            label: "Add yourself to the map",
            icon: (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <circle cx="10" cy="8" r="4" stroke="#1f4e9c" strokeWidth="2" />
                <path
                  d="M2 20c0-4 3.6-7 8-7"
                  stroke="#1f4e9c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M18 14v6M15 17h6"
                  stroke="#1f4e9c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ),
            onClick: () => {
              window.location.href = "/register";
            },
          },
        ]
      : []),
  ].filter((a) => !dismissedActions.has(a.id));

  return (
    <div className="relative h-dvh w-full">
      <MapOverlayActions actions={allActions} onDismiss={dismissAction} />
      <MapLegend />

      {showFilters && (
        <MapFilterPanel
          filters={filters}
          onChange={setFilters}
          organizations={organizations}
          matchCount={filteredPins.length}
          onClose={() => setShowFilters(false)}
        />
      )}

      {/* ── Filter banner ── */}
      {(venueFilter || participantFilter) && (
        <div className="pointer-events-auto absolute bottom-16 left-1/2 z-10 flex -translate-x-1/2 items-center gap-3 rounded-full bg-white/95 px-4 py-2 shadow-md backdrop-blur-sm">
          <span className="text-sm font-medium text-gray-700">
            {venueFilter
              ? `Participants in ${countryName(venueFilter.country)} · ${venueFilter.ids.size} person${venueFilter.ids.size !== 1 ? "s" : ""}`
              : `Venues for ${participantFilter!.name} · ${participantFilter!.venueKeys.size} countr${participantFilter!.venueKeys.size !== 1 ? "ies" : "y"}`}
          </span>
          <button
            onClick={() => { setVenueFilter(null); setParticipantFilter(null); }}
            className="flex cursor-pointer items-center gap-1 rounded-full border-0 bg-gray-100 px-2.5 py-0.5 text-xs text-gray-500 hover:bg-gray-200"
          >
            Clear ✕
          </button>
        </div>
      )}

      {loading && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-start justify-center pt-16">
          <span className="rounded-full bg-white/90 px-3 py-1.5 text-sm text-gray-500 shadow-sm backdrop-blur-sm">
            Loading map…
          </span>
        </div>
      )}
      <div className="h-full w-full overflow-hidden">
        <MapGL
          ref={mapRef as React.Ref<never>}
          initialViewState={{ longitude: 10, latitude: 50, zoom: 3.5 }}
          style={{ width: "100%", height: "100%" }}
          mapStyle={MAP_STYLE}
          attributionControl={{}}
          projection="globe"
          maxZoom={7}
          minZoom={3}
          onMove={(e) => setZoom(e.viewState.zoom)}
        >
          <NavigationControl position="top-left" />

          {/* ── Clusters ── */}
          {multiClusters.map((cluster) => {
            const hasMe = cluster.pins.some((p) => p.is_me);
            const size = Math.min(52, 30 + cluster.pins.length * 2);
            return (
              <Marker
                key={cluster.key}
                longitude={cluster.longitude}
                latitude={cluster.latitude}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  flyTo(cluster.longitude, cluster.latitude, Math.min(7, zoom + 1.8));
                }}
              >
                <div
                  className="flex cursor-pointer items-center justify-center rounded-full font-semibold text-white shadow-md transition-transform hover:scale-110"
                  style={{
                    width: size,
                    height: size,
                    background: hasMe ? "#e85d04" : "#1f4e9c",
                    border: "3px solid rgba(255,255,255,0.85)",
                    fontSize: cluster.pins.length > 99 ? 11 : 13,
                  }}
                  title={`${cluster.pins.length} people — click to zoom in`}
                >
                  {cluster.pins.length}
                </div>
              </Marker>
            );
          })}

          {/* ── Location pins ── */}
          {singlePins.map((pin) => {
            const isVenueFiltered = venueFilter !== null;
            const isParticipantFiltered = participantFilter !== null;
            const isHighlighted = venueFilter?.ids.has(pin.id) ?? false;
            const isParticipant = participantFilter?.id === pin.id;
            const isDimmed = (isVenueFiltered && !isHighlighted) || (isParticipantFiltered && !isParticipant);
            return (
              <Marker
                key={`loc-${pin.id}`}
                longitude={pin.longitude}
                latitude={pin.latitude}
                anchor="bottom"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  handleLocationClick(pin);
                }}
              >
                <div style={{ opacity: isDimmed ? 0.15 : 1, transition: "opacity 0.2s" }}>
                  <LocationPinSvg
                    fill={isHighlighted ? "#e85d04" : isParticipant ? "#e85d04" : pin.is_me ? "#ffd617" : "#1f4e9c"}
                    stroke={isHighlighted || isParticipant ? "#ffffff" : pin.is_me ? "#1f4e9c" : "#ffffff"}
                    size={isHighlighted || isParticipant ? 34 : pin.is_me ? 36 : 28}
                  />
                </div>
              </Marker>
            );
          })}

          {/* ── Project venue pins ── */}
          {/* Hidden during venue filter; shown (with highlighting) during participant filter */}
          {!venueFilter && venuePins.map((vp) => {
            const isMeHere = vp.participants.some((p) => p.is_me);
            const isHighlightedVenue = participantFilter?.venueKeys.has(vp.key) ?? false;
            const isDimmedVenue = participantFilter !== null && !isHighlightedVenue;
            return (
              <Marker
                key={vp.key}
                longitude={vp.longitude}
                latitude={vp.latitude}
                anchor="center"
                onClick={(e) => {
                  e.originalEvent.stopPropagation();
                  handleVenueClick(vp);
                }}
              >
                <div style={{ opacity: isDimmedVenue ? 0.15 : 1, transition: "opacity 0.2s" }}>
                  <VenuePinSvg isMe={isHighlightedVenue || isMeHere} size={isHighlightedVenue ? 26 : isMeHere ? 26 : 20} />
                </div>
              </Marker>
            );
          })}

          {/* ── Location popup ── */}
          {selectedPin && (
            <Popup
              longitude={selectedPin.longitude}
              latitude={selectedPin.latitude}
              anchor="bottom"
              offset={[0, -40] as [number, number]}
              closeOnClick={false}
              onClose={() => setSelectedPin(null)}
              maxWidth="320px"
            >
              <LocationPopup
                pin={selectedPin}
                venueFilter={venueFilter}
                onShowVenues={() => handleShowVenues(selectedPin)}
              />
            </Popup>
          )}
        </MapGL>
      </div>
    </div>
  );
}

// ── Popup content components ─────────────────────────────────────

function LocationPopup({
  pin,
  venueFilter,
  onShowVenues,
}: {
  pin: AlumniPin;
  venueFilter: { country: string; ids: Set<number> } | null;
  onShowVenues: () => void;
}) {
  const venueProjects = venueFilter
    ? pin.projects.filter((p) => p.venue_country === venueFilter.country)
    : [];
  const otherProjects = venueFilter
    ? pin.projects.filter((p) => p.venue_country !== venueFilter.country)
    : pin.projects;
  const hasVenues = pin.projects.some((p) => p.venue_country && COUNTRY_CENTROIDS[p.venue_country]);

  return (
    <div className="p-1" style={{ maxHeight: 320, overflowY: "auto" }}>
      <div className="mb-1 flex items-center gap-1.5">
        <LocationPinSvg fill="#1f4e9c" stroke="#ffffff" size={14} />
        <Link to={`/app/participants/${pin.id}`} className="text-[15px] font-semibold hover:underline">
          {pin.name}
        </Link>
        {pin.is_me && <span className="badge open">You</span>}
        {pin.map_visibility === "connections" && (
          <span className="badge pending" title="Visible to you because you're in their network">
            Network
          </span>
        )}
      </div>
      <p className="muted my-1 text-[13px]">
        {[pin.current_city, countryName(pin.current_country || "")]
          .filter(Boolean)
          .join(", ")}
      </p>
      <p className="muted my-1 text-[13px]">
        {pin.organization.name} · {countryName(pin.organization.country)}
      </p>
      {pin.bio && <p className="my-2 text-[13px]">{pin.bio}</p>}

      {hasVenues && (
        <button
          onClick={onShowVenues}
          className="mt-1 flex cursor-pointer items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
        >
          Show venues on map →
        </button>
      )}

      {venueProjects.length > 0 && (
        <>
          <p className="muted mt-2 text-[11px] font-semibold uppercase tracking-wide">
            Projects in {countryName(venueFilter!.country)}
          </p>
          <ul className="clean my-1">
            {venueProjects.map((p) => (
              <li key={p.id} className="border-b border-orange-100 bg-orange-50 px-1 py-0.5 text-xs">
                <strong>{p.title}</strong>
                <br />
                <span className="muted">
                  {p.key_action} · {projectTypeLabel(p.project_type)}
                  {p.starts_on && ` · ${p.starts_on}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      {otherProjects.length > 0 && (
        <>
          <p className="muted mt-2 text-[11px] font-semibold uppercase tracking-wide">
            {venueProjects.length > 0 ? "Other projects" : "Projects participated in"}
          </p>
          <ul className="clean my-1">
            {otherProjects.map((p) => (
              <li key={p.id} className="border-b border-gray-100 py-0.5 text-xs">
                <strong>{p.title}</strong>
                <br />
                <span className="muted">
                  {p.key_action} · {projectTypeLabel(p.project_type)}
                  {p.venue_country && ` · ${countryName(p.venue_country)}`}
                  {p.starts_on && ` · ${p.starts_on}`}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
