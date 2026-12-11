import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  Map as MapGL,
  NavigationControl,
  Source,
  Layer,
} from "@vis.gl/react-maplibre";
import type { FillLayerSpecification, LineLayerSpecification, MapMouseEvent } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useParams, Link } from "react-router-dom";
import { apiClient } from "../../shared/api/client";
import { countryName } from "../../shared/constants/countries";
import { MAP_STYLE } from "./constants";

// Natural Earth 110m countries GeoJSON (public domain, ~400 KB)
const COUNTRIES_GEOJSON_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson";

interface OrgInfo {
  id: number;
  name: string;
  country: string;
}

// ── Choropleth layer specs ───────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyPaint = Record<string, any>;

function buildFillLayer(counts: Record<string, number>): FillLayerSpecification {
  const max = Math.max(...Object.values(counts), 1);
  const matchArgs: (string | number)[] = [];
  for (const [iso, count] of Object.entries(counts)) {
    matchArgs.push(iso, count);
  }

  return {
    id: "country-fill",
    type: "fill",
    source: "countries",
    paint: {
      "fill-color": [
        "interpolate", ["linear"],
        ["/", ["match", ["get", "ISO_A2"], ...matchArgs, 0], max],
        0, "#e8eef7", 0.1, "#b8cce8", 0.3, "#6699cc", 0.6, "#2d6eb5", 1.0, "#1f4e9c",
      ],
      "fill-opacity": 0.75,
    } as AnyPaint,
  };
}

const OUTLINE_LAYER: LineLayerSpecification = {
  id: "country-outline",
  type: "line",
  source: "countries",
  paint: { "line-color": "#9eb5d4", "line-width": 0.5 } as AnyPaint,
};

const HIGHLIGHT_LAYER: FillLayerSpecification = {
  id: "country-highlight",
  type: "fill",
  source: "countries",
  paint: {
    "fill-color": "#ffd617",
    "fill-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 0.6, 0],
  } as AnyPaint,
};

// ── Main component ───────────────────────────────────────────────

export default function OrgHeatmap() {
  const { id } = useParams<{ id: string }>();
  const mapRef = useRef<unknown>(null);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [geoJson, setGeoJson] = useState<any>(null);
  const [tooltip, setTooltip] = useState<{ country: string; count: number; x: number; y: number } | null>(null);
  const hoveredIdRef = useRef<string | number | null>(null);

  // Fetch org info + participant origins in parallel
  useEffect(() => {
    setLoading(true);
    setNotFound(false);

    Promise.all([
      apiClient.get<{ organization: { id: number; name: string; country: string } }>(`/api/v1/organizations/${id}`),
      apiClient.get<Record<string, number>>(`/api/v1/organizations/${id}/participant_origins`),
    ])
      .then(([orgData, originsData]) => {
        setOrg({ id: orgData.organization.id, name: orgData.organization.name, country: orgData.organization.country });
        setCounts(originsData);
      })
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id]);

  // Fetch GeoJSON once
  useEffect(() => {
    fetch(COUNTRIES_GEOJSON_URL)
      .then((r) => r.json())
      .then(setGeoJson)
      .catch(() => {/* non-fatal */});
  }, []);

  const handleMouseMove = useCallback(
    (e: MapMouseEvent) => {
      const map = (mapRef.current as { getMap?: () => unknown })?.getMap?.() as {
        setFeatureState: (f: object, s: object) => void;
        queryRenderedFeatures: (p: unknown, o: object) => { id?: string | number; properties?: Record<string, unknown> }[];
      } | null;
      if (!map) return;

      const features = map.queryRenderedFeatures(e.point, {
        layers: ["country-fill"],
      });

      if (hoveredIdRef.current !== null) {
        map.setFeatureState(
          { source: "countries", id: hoveredIdRef.current },
          { hover: false }
        );
        hoveredIdRef.current = null;
      }

      if (features.length > 0) {
        const f = features[0];
        const fid = f.id;
        if (fid !== undefined && fid !== null) {
          map.setFeatureState({ source: "countries", id: fid }, { hover: true });
          hoveredIdRef.current = fid;
        }
        const iso = f.properties?.ISO_A2 as string | undefined;
        if (iso) {
          const count = counts[iso] ?? 0;
          setTooltip({ country: iso, count, x: e.point.x, y: e.point.y });
          return;
        }
      }
      setTooltip(null);
    },
    [counts]
  );

  const handleMouseLeave = useCallback(() => {
    setTooltip(null);
    const map = (mapRef.current as { getMap?: () => unknown })?.getMap?.() as {
      setFeatureState: (f: object, s: object) => void;
    } | null;
    if (map && hoveredIdRef.current !== null) {
      map.setFeatureState(
        { source: "countries", id: hoveredIdRef.current },
        { hover: false }
      );
      hoveredIdRef.current = null;
    }
  }, []);

  const totalParticipants = Object.values(counts).reduce((s, n) => s + n, 0);
  const countryCount = Object.keys(counts).length;

  if (loading) {
    return (
      <div className="flex h-dvh items-center justify-center">
        <span className="muted text-sm">Loading heatmap…</span>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3">
        <p className="muted">Organisation not found.</p>
        <Link to="/app/alumni-map" className="btn px-4 py-1.5 text-sm">
          Back to alumni map
        </Link>
      </div>
    );
  }

  const fillLayer = buildFillLayer(counts);

  return (
    <div className="relative h-dvh w-full">
      {/* Header */}
      <div className="pointer-events-none absolute top-4 left-1/2 z-10 -translate-x-1/2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 shadow-md backdrop-blur-sm">
          <span className="text-sm font-semibold text-gray-800">{org?.name}</span>
          <span className="muted text-sm">· Participant origins</span>
          {totalParticipants > 0 && (
            <span className="badge open">
              {totalParticipants} participant{totalParticipants !== 1 ? "s" : ""} · {countryCount} countr{countryCount !== 1 ? "ies" : "y"}
            </span>
          )}
          {org && (
            <Link
              to={`/app/organizations/${org.id}`}
              className="ml-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
            >
              ← Org profile
            </Link>
          )}
        </div>
      </div>

      {/* Colour scale legend */}
      <div className="pointer-events-none absolute bottom-8 left-3 z-10 rounded-lg bg-white/90 px-3 py-2 shadow-md backdrop-blur-sm">
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-gray-600">Participants</p>
        <div className="flex items-center gap-1.5">
          <div
            className="h-3 w-28 rounded-sm"
            style={{
              background: "linear-gradient(to right, #e8eef7, #b8cce8, #6699cc, #2d6eb5, #1f4e9c)",
            }}
          />
        </div>
        <div className="mt-0.5 flex justify-between text-[10px] text-gray-500">
          <span>0</span>
          <span>{Math.max(...Object.values(counts), 0)}</span>
        </div>
      </div>

      {/* Hover tooltip */}
      {tooltip && (
        <div
          className="pointer-events-none absolute z-20 rounded-lg bg-white/95 px-3 py-2 shadow-lg backdrop-blur-sm"
          style={{ left: tooltip.x + 12, top: tooltip.y - 8 }}
        >
          <p className="text-sm font-semibold text-gray-800">{countryName(tooltip.country)}</p>
          <p className="muted text-xs">
            {tooltip.count} participant{tooltip.count !== 1 ? "s" : ""}
          </p>
        </div>
      )}

      {totalParticipants === 0 && !loading && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="rounded-xl bg-white/90 px-6 py-4 shadow-md backdrop-blur-sm text-center">
            <p className="text-sm font-medium text-gray-700">No participant location data yet.</p>
            <p className="muted mt-1 text-xs">Participants need to set their current country in their profile.</p>
          </div>
        </div>
      )}

      <div className="h-full w-full overflow-hidden">
        <MapGL
          ref={mapRef as React.Ref<never>}
          initialViewState={{ longitude: 10, latitude: 48, zoom: 3 }}
          style={{ width: "100%", height: "100%" }}
          mapStyle={MAP_STYLE}
          attributionControl={{}}
          projection="globe"
          maxZoom={7}
          minZoom={1.5}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
        >
          <NavigationControl position="top-left" />

          {geoJson && (
            <Source
              id="countries"
              type="geojson"
              data={geoJson}
              promoteId="ISO_A2"
            >
              <Layer {...fillLayer} />
              <Layer {...OUTLINE_LAYER} />
              <Layer {...HIGHLIGHT_LAYER} />
            </Source>
          )}
        </MapGL>
      </div>
    </div>
  );
}
