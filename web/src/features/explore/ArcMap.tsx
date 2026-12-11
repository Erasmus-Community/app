import React, { useCallback, useMemo, useRef } from "react";
import { Layer, Map as MapGL, Marker, NavigationControl, Source } from "@vis.gl/react-maplibre";
import type { MapRef } from "@vis.gl/react-maplibre";
import type { LayerSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { MAP_STYLE } from "../map/constants";

type LngLat = [number, number];

export interface Arc {
  id: string | number;
  from: LngLat;
  to: LngLat;
  color: string;
  dashed?: boolean;
  width?: number;
}

export interface MapPoint {
  id: string | number;
  coord: LngLat;
  color: string;
  label?: string;
  kind?: "dot" | "star" | "logo";
  text?: string;
  onClick?: () => void;
  highlighted?: boolean;
}

function arcLine(from: LngLat, to: LngLat): LngLat[] {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const cx = (x1 + x2) / 2 - (y2 - y1) * 0.2;
  const cy = (y1 + y2) / 2 + (x2 - x1) * 0.2;
  return Array.from({ length: 41 }, (_, i) => {
    const t = i / 40;
    const u = 1 - t;
    return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2];
  });
}

const solid: LayerSpecification = {
  id: "arcs",
  type: "line",
  source: "arcs",
  filter: ["!", ["get", "dashed"]],
  layout: { "line-cap": "round" },
  paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": 0.7 },
};

const dashed: LayerSpecification = {
  id: "arcs-dashed",
  type: "line",
  source: "arcs",
  filter: ["get", "dashed"],
  paint: { "line-color": ["get", "color"], "line-width": ["get", "width"], "line-opacity": 0.8, "line-dasharray": [2, 2] },
};

export default function ArcMap({
  arcs,
  points,
  height = 320,
  className = "",
}: {
  arcs: Arc[];
  points: MapPoint[];
  height?: number | string;
  className?: string;
}) {
  const ref = useRef<MapRef>(null);

  const data = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: arcs.map((a) => ({
        type: "Feature" as const,
        properties: { color: a.color, dashed: !!a.dashed, width: a.width ?? 2 },
        geometry: { type: "LineString" as const, coordinates: arcLine(a.from, a.to) },
      })),
    }),
    [arcs],
  );

  const fit = useCallback(() => {
    const coords = [...points.map((p) => p.coord), ...arcs.flatMap((a) => [a.from, a.to])];
    if (coords.length === 0) return;
    const lons = coords.map((c) => c[0]);
    const lats = coords.map((c) => c[1]);
    const span = Math.max(Math.max(...lons) - Math.min(...lons), Math.max(...lats) - Math.min(...lats));
    if (span < 0.5) {
      ref.current?.jumpTo({ center: coords[0], zoom: 5 });
      return;
    }
    ref.current?.fitBounds(
      [
        [Math.min(...lons), Math.min(...lats)],
        [Math.max(...lons), Math.max(...lats)],
      ],
      { padding: 40, duration: 0, maxZoom: 6 },
    );
  }, [points, arcs]);

  return (
    <div className={`overflow-hidden rounded-lg border border-gray-200 ${className}`} style={{ height }}>
      <MapGL
        ref={ref}
        initialViewState={{ longitude: 12, latitude: 49, zoom: 3 }}
        style={{ width: "100%", height: "100%" }}
        mapStyle={MAP_STYLE}
        onLoad={fit}
        cooperativeGestures
        attributionControl={{ compact: true }}
      >
        <NavigationControl position="top-left" showCompass={false} />
        <Source id="arcs" type="geojson" data={data}>
          <Layer {...solid} />
          <Layer {...dashed} />
        </Source>
        {points.map((p) => (
          <Marker key={p.id} longitude={p.coord[0]} latitude={p.coord[1]} anchor="center" onClick={p.onClick}>
            <PointMarker point={p} />
          </Marker>
        ))}
      </MapGL>
    </div>
  );
}

function PointMarker({ point }: { point: MapPoint }) {
  const clickable = point.onClick ? "cursor-pointer" : "";
  if (point.kind === "star") {
    return (
      <span
        title={point.label}
        className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-eu-blue bg-eu-yellow text-xs shadow-md ${clickable}`}
      >
        ★
      </span>
    );
  }
  if (point.kind === "logo") {
    return (
      <span
        title={point.label}
        className={`flex h-7 w-7 items-center justify-center rounded-lg text-[10px] font-bold text-white shadow-md transition-transform hover:scale-110 ${clickable} ${point.highlighted ? "ring-2 ring-eu-yellow" : ""}`}
        style={{ background: point.color }}
      >
        {point.text}
      </span>
    );
  }
  return (
    <span
      title={point.label}
      className={`block h-3 w-3 rounded-full border-2 border-white shadow ${clickable}`}
      style={{ background: point.color }}
    />
  );
}
