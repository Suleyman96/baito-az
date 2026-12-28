import { Map as MapLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type MapOptions, type StyleSpecification } from "maplibre-gl";
import { currentTheme, subscribeToTheme } from "@/components/ThemeToggle";
import type { Point } from "@/lib/geo";
import type { MapControlTexts } from "./canvas";
import "./maplibre.css";

// What all maps of the site share: MapLibre with the free tiles of OpenFreeMap (docs/maps.md). Import it only with
// import(), when a map opens: the library is large

// The bundler gives the file an address of its own, where the library would not look for it
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const STYLES = { light: "https://tiles.openfreemap.org/styles/liberty", dark: "https://tiles.openfreemap.org/styles/dark" };
const STYLE_TIMEOUT_MS = 15_000;

export const toLngLat = ({ latitude, longitude }: Point): [number, number] => [longitude, latitude];

/** The style with the names that people here use: Azerbaijani, else the local one. As it comes, it prefers English, and is hard to read when dark. */
async function loadStyle(theme: keyof typeof STYLES): Promise<StyleSpecification> {
  const response = await fetch(STYLES[theme], { signal: AbortSignal.timeout(STYLE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Map style error ${response.status}`);
  const style: StyleSpecification = await response.json();
  const labelColor = getComputedStyle(document.documentElement).getPropertyValue("--token-map-label").trim();
  for (const layer of style.layers) {
    if (layer.type !== "symbol" || !JSON.stringify(layer.layout?.["text-field"] ?? "").includes('"name')) continue;
    layer.layout!["text-field"] = ["coalesce", ["get", "name:az"], ["get", "name"]];
    if (theme === "dark") layer.paint = { ...layer.paint, "text-color": labelColor };
  }
  return style;
}

type OpenOptions = Pick<MapOptions, "bounds" | "center" | "zoom"> & {
  texts: MapControlTexts;
  /** What a screen reader calls the map itself */
  label: string;
  zoomButtons: boolean;
  /** "always": one finger and the wheel move the page. "short": only on a very low window. */
  leaveRoomToScroll: "always" | "short";
  /** The map is broken for good. A single part that does not load is not. */
  onBroken: () => void;
};

/** A map in `element` that follows the site's theme. Rejects without WebGL, and when the style does not load. */
export async function openMap(element: HTMLElement, { texts, label, zoomButtons, leaveRoomToScroll, onBroken, ...view }: OpenOptions) {
  let theme = currentTheme();
  const style = await loadStyle(theme);
  // Its own box: the next map can open in `element` before this one has left
  const box = document.createElement("div");
  box.className = "size-full";
  box.dataset.mapTheme = theme;
  element.append(box);

  let map: MapLibre;
  try {
    map = new MapLibre({
      ...view,
      container: box,
      style,
      // North stays up: the searched rectangle would not fit a turned map
      dragRotate: false,
      touchPitch: false,
      maxPitch: 0,
      renderWorldCopies: false,
      attributionControl: { compact: false },
      locale: {
        "Map.Title": label,
        "Marker.Title": texts.pin,
        "NavigationControl.ZoomIn": texts.zoomIn,
        "NavigationControl.ZoomOut": texts.zoomOut,
        "CooperativeGesturesHandler.WindowsHelpText": texts.scrollWithCtrl,
        "CooperativeGesturesHandler.MacHelpText": texts.scrollWithCmd,
        "CooperativeGesturesHandler.MobileHelpText": texts.twoFingers,
      },
    });
  } catch (error) {
    box.remove();
    throw error;
  }
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  if (zoomButtons) map.addControl(new NavigationControl({ showCompass: false }), "top-right");

  // Without the list of tiles nothing can be drawn. An error with a tile is about that one only
  map.on("error", (event) => {
    if ("sourceId" in event && !("tile" in event)) onBroken();
  });

  const unfollow = subscribeToTheme(async () => {
    const next = currentTheme();
    if (next === theme) return;
    theme = next;
    const nextStyle = await loadStyle(next).catch(() => null);
    // Changed back meanwhile, or the map has left
    if (!nextStyle || theme !== next || !box.isConnected) return;
    box.dataset.mapTheme = next;
    map.setStyle(nextStyle, { diff: false });
  });

  // On a very low window (a page zoomed to 400 %) the map would otherwise leave no way past it. The same height as
  // "short" in globals.css
  const short = matchMedia("(max-height: 22rem)");
  const applyRoom = () => (leaveRoomToScroll === "always" || short.matches ? map.cooperativeGestures.enable() : map.cooperativeGestures.disable());
  short.addEventListener("change", applyRoom);
  applyRoom();

  const destroy = () => {
    unfollow();
    short.removeEventListener("change", applyRoom);
    map.remove();
    box.remove();
  };
  return { map, destroy };
}

/** How far the point of an approximate job can be from the real place; the server rounds to a grid of about 1 km */
const AREA_RADIUS_METRES = 1000;
const METRES_PER_DEGREE = 111_320;

function circle({ latitude, longitude }: Point) {
  const height = AREA_RADIUS_METRES / METRES_PER_DEGREE;
  const width = height / Math.cos((latitude * Math.PI) / 180);
  const corners = Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    return [longitude + width * Math.cos(angle), latitude + height * Math.sin(angle)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [corners] } };
}

/** Draws circles around approximate places. Returns how to change which. */
export function drawAreas(map: MapLibre, points: Point[] = []) {
  let ready = false;
  const draw = () => {
    const data = { type: "FeatureCollection" as const, features: points.map(circle) };
    const drawn = map.getSource<GeoJSONSource>("areas");
    if (drawn) return void drawn.setData(data);
    const color = getComputedStyle(map.getContainer()).getPropertyValue("--token-text-place").trim();
    map.addSource("areas", { type: "geojson", data });
    map.addLayer({ id: "areas", type: "fill", source: "areas", paint: { "fill-color": color, "fill-opacity": 0.15 } });
    map.addLayer({ id: "area-lines", type: "line", source: "areas", paint: { "line-color": color, "line-width": 1.5 } });
  };
  // Another theme is another style, which starts without them
  map.on("styledataloading", () => (ready = false));
  map.on("style.load", () => {
    ready = true;
    draw();
  });
  return (next: Point[]) => {
    points = next;
    if (ready) draw();
  };
}
