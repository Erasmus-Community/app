import React, { useEffect, useRef, useState, useCallback, useMemo } from "react";
import {
  Map as MapGL,
  Marker,
  Popup,
  NavigationControl,
} from "@vis.gl/react-maplibre";
import "maplibre-gl/dist/maplibre-gl.css";
import { useParams, Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { countryName } from "../../shared/constants/countries";
import { projectTypeLabel } from "../organization/constants";
import { MAP_STYLE } from "./constants";
import { COUNTRY_CENTROIDS } from "./countryCentroids";
import type { AlumniPin, VenuePin } from "./types";

// ── Pin SVGs (copied from AlumniMap) ────────────────────────────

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

function VenuePinSvg({ highlighted, size = 22 }: { highlighted?: boolean; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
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
        fill={highlighted ? "#ffd617" : "#ffffff"}
        stroke="#1f4e9c"
        strokeWidth="2"
      />
      <circle cx="12" cy="12" r="3" fill="#1f4e9c" />
    </svg>
  );
}

// ── Helpers ──────────────────────────────────────────────────────

function buildVenuePinsForUser(pin: AlumniPin): VenuePin[] {
  const byCountry = new Map<string, { coords: [number, number]; projects: AlumniPin["projects"] }>();

  for (const project of pin.projects) {
    if (!project.venue_country) continue;
    const coords = COUNTRY_CENTROIDS[project.venue_country];
    if (!coords) continue;

    if (!byCountry.has(project.venue_country)) {
      byCountry.set(project.venue_country, { coords, projects: [] });
    }
    byCountry.get(project.venue_country)!.projects.push(project);
  }

  return Array.from(byCountry.entries()).map(([country, { coords, projects }]) => ({
    key: `venue-${country}`,
    latitude: coords[1],
    longitude: coords[0],
    country,
    participants: [
      {
        id: pin.id,
        name: pin.name,
        organization: pin.organization,
        is_me: pin.is_me,
        projects,
      },
    ],
  }));
}

// ── Main component ───────────────────────────────────────────────

export default function ParticipantMap() {
  const { id } = useParams<{ id: string }>();
  const mapRef = useRef<{
    flyTo: (opts: { center: [number, number]; zoom: number; duration: number }) => void;
  } | null>(null);

  const [pin, setPin] = useState<AlumniPin | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [selectedVenue, setSelectedVenue] = useState<VenuePin | null>(null);
  const [showLocationPopup, setShowLocationPopup] = useState(false);

  useEffect(() => {
    setLoading(true);
    setNotFound(false);
    apiClient
      .get<AlumniPin>(`/api/v1/participants/${id}/map_data`)
      .then((data) => {
        setPin(data);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  const venuePins = useMemo(() => (pin ? buildVenuePinsForUser(pin) : []), [pin]);

  const flyTo = useCallback((lng: number, lat: number, zoom = 5) => {
    mapRef.current?.flyTo({ center: [lng, lat], zoom, duration: 800 });
  }, []);

  // Centre map on user's location once loaded
  useEffect(() => {
    if (pin) {
      flyTo(pin.longitude, pin.latitude, 5);
    }
  }, [pin, flyTo]);

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <span className="muted text-sm">Loading map…</span>
      </div>
    );
  }

  if (notFound || !pin) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3">
        <p className="muted">This participant's map is not available.</p>
        <Link to="/app/alumni-map" className="btn px-4 py-1.5 text-sm">
          Back to alumni map
        </Link>
      </div>
    );
  }

  return (
    <div className="relative h-dvh w-full">
      {/* Header strip */}
      <div className="pointer-events-none absolute top-4 left-1/2 z-10 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 shadow-md backdrop-blur-sm">
          <LocationPinSvg fill="#1f4e9c" stroke="#ffffff" size={16} />
          <span className="text-sm font-semibold text-gray-800">{pin.name}</span>
          {pin.organization && (
            <span className="muted text-sm">· {pin.organization.name}</span>
          )}
          {venuePins.length > 0 && (
            <span className="badge open">{venuePins.length} venue{venuePins.length !== 1 ? "s" : ""}</span>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="pointer-events-none absolute bottom-8 left-3 z-10 rounded-lg bg-white/90 px-3 py-2 shadow-md backdrop-blur-sm">
        <div className="flex items-center gap-2 text-xs text-gray-700">
          <LocationPinSvg fill="#1f4e9c" stroke="#ffffff" size={14} />
          <span>Current location</span>
        </div>
        <div className="mt-1.5 flex items-center gap-2 text-xs text-gray-700">
          <VenuePinSvg size={14} />
          <span>Project venue</span>
        </div>
      </div>

      <div className="h-full w-full overflow-hidden">
        <MapGL
          ref={mapRef as React.Ref<never>}
          initialViewState={{ longitude: pin.longitude, latitude: pin.latitude, zoom: 4 }}
          style={{ width: "100%", height: "100%" }}
          mapStyle={MAP_STYLE}
          attributionControl={{}}
          projection="globe"
          maxZoom={7}
          minZoom={2}
        >
          <NavigationControl position="top-left" />

          {/* Location pin */}
          <Marker
            longitude={pin.longitude}
            latitude={pin.latitude}
            anchor="bottom"
            onClick={(e) => {
              e.originalEvent.stopPropagation();
              setSelectedVenue(null);
              setShowLocationPopup(true);
            }}
          >
            <LocationPinSvg
              fill={pin.is_me ? "#ffd617" : "#1f4e9c"}
              stroke={pin.is_me ? "#1f4e9c" : "#ffffff"}
              size={36}
            />
          </Marker>

          {/* Venue pins */}
          {venuePins.map((vp) => (
            <Marker
              key={vp.key}
              longitude={vp.longitude}
              latitude={vp.latitude}
              anchor="center"
              onClick={(e) => {
                e.originalEvent.stopPropagation();
                setShowLocationPopup(false);
                setSelectedVenue(vp);
                flyTo(vp.longitude, vp.latitude, 5);
              }}
            >
              <VenuePinSvg highlighted={selectedVenue?.key === vp.key} size={22} />
            </Marker>
          ))}

          {/* Lines from location to each venue */}
          {venuePins.length > 0 && (
            <svg
              style={{ position: "absolute", inset: 0, pointerEvents: "none", display: "none" }}
            />
          )}

          {/* Location popup */}
          {showLocationPopup && (
            <Popup
              longitude={pin.longitude}
              latitude={pin.latitude}
              anchor="bottom"
              offset={[0, -40] as [number, number]}
              closeOnClick={false}
              onClose={() => setShowLocationPopup(false)}
              maxWidth="300px"
            >
              <div className="p-1">
                <div className="mb-1 flex items-center gap-1.5">
                  <LocationPinSvg fill="#1f4e9c" stroke="#ffffff" size={14} />
                  <strong className="text-[15px]">{pin.name}</strong>
                  {pin.is_me && <span className="badge open">You</span>}
                </div>
                {(pin.current_city || pin.current_country) && (
                  <p className="muted my-1 text-[13px]">
                    {[pin.current_city, countryName(pin.current_country || "")]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                )}
                {pin.organization && (
                  <p className="muted my-1 text-[13px]">
                    {pin.organization.name} · {countryName(pin.organization.country)}
                  </p>
                )}
                {pin.bio && <p className="my-2 text-[13px]">{pin.bio}</p>}
                <p className="muted mt-2 text-[11px]">
                  {pin.projects.length} project{pin.projects.length !== 1 ? "s" : ""} participated in
                </p>
              </div>
            </Popup>
          )}

          {/* Venue popup */}
          {selectedVenue && (
            <Popup
              longitude={selectedVenue.longitude}
              latitude={selectedVenue.latitude}
              anchor="bottom"
              offset={[0, -14] as [number, number]}
              closeOnClick={false}
              onClose={() => setSelectedVenue(null)}
              maxWidth="300px"
            >
              <div className="p-1" style={{ maxHeight: 260, overflowY: "auto" }}>
                <div className="mb-1 flex items-center gap-1.5">
                  <VenuePinSvg size={14} />
                  <strong className="text-[14px]">{countryName(selectedVenue.country)}</strong>
                </div>
                <p className="muted mb-2 text-[11px] font-semibold uppercase tracking-wide">
                  Projects at this venue
                </p>
                <ul className="clean">
                  {selectedVenue.participants[0]?.projects.map((p) => (
                    <li key={p.id} className="border-b border-gray-100 py-0.5 text-xs">
                      <strong>{p.title}</strong>
                      <br />
                      <span className="muted">
                        {p.key_action} · {projectTypeLabel(p.project_type)}
                        {p.starts_on && ` · ${p.starts_on}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Popup>
          )}
        </MapGL>
      </div>
    </div>
  );
}
