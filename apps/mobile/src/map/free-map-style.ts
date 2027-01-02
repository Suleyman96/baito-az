import { colors, type ColorMode } from "@baito/tokens";
import type { StyleSpecification } from "@maplibre/maplibre-react-native";
import { keepPreviousData, useQuery } from "@tanstack/react-query";

import type { Point } from "./areas";

const addresses: Record<ColorMode, string> = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
const timeoutMs = 15_000;

/** The names that people here use: Azerbaijani, else the local one. As it comes, the style prefers English, and is hard to read when dark */
export function withLocalNames(style: StyleSpecification, mode: ColorMode): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) => {
      if (layer.type !== "symbol" || !JSON.stringify(layer.layout?.["text-field"] ?? "").includes('"name')) return layer;
      return {
        ...layer,
        layout: { ...layer.layout, "text-field": ["coalesce", ["get", "name:az"], ["get", "name"]] },
        paint: mode === "dark" ? { ...layer.paint, "text-color": colors.dark.mapLabel } : layer.paint,
      };
    }),
  };
}

async function loadStyle(mode: ColorMode): Promise<StyleSpecification> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), timeoutMs);
  try {
    const response = await fetch(addresses[mode], { signal: stop.signal });
    if (!response.ok) throw new Error(`Map style error ${response.status}`);
    return withLocalNames(await response.json(), mode);
  } finally {
    clearTimeout(timer);
  }
}

/** How the map looks. Loaded once while the app is open; the map then loads the rest itself */
export const useMapStyle = (mode: ColorMode) =>
  useQuery({
    queryKey: ["map-style", mode],
    queryFn: () => loadStyle(mode),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    // A map that changes between light and dark stays where it is
    placeholderData: keepPreviousData,
  });

const metresPerDegree = 111_320;
const corners = 64;

/** The map draws shapes only, so a circle is one with many corners */
export function circleAround({ latitude, longitude }: Point, radiusMetres: number) {
  const height = radiusMetres / metresPerDegree;
  const width = height / Math.cos((latitude * Math.PI) / 180);
  const ring = Array.from({ length: corners + 1 }, (_, corner) => {
    const angle = (corner / corners) * 2 * Math.PI;
    return [longitude + width * Math.cos(angle), latitude + height * Math.sin(angle)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}
