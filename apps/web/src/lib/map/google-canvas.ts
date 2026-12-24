import { leaveRoomToScroll, loadGoogleMaps, MAP_ID, onMapsRefused } from "@/lib/google-maps";
import type { Point } from "@/lib/geo";
import { toBounds } from "./areas";
import type { CreateJobCanvas, PinView } from "./canvas";

/** How far the point of an approximate job can be from the real place; the server rounds to a grid of about 1 km */
const AREA_RADIUS_METRES = 1000;

const PIN = "flex h-9 items-center whitespace-nowrap rounded-full border-2 px-3 text-small font-extrabold shadow-[0_3px_10px_rgba(11,27,51,0.25)]";
const LOOK: Record<PinView["look"], string> = {
  exact: "border-surface bg-surface text-foreground",
  // Also without color it is another kind of pin: "≈" and a broken line
  approximate: "border-dashed border-token-text-place bg-surface text-token-text-place",
  group: "border-surface bg-token-action-strong text-token-on-action-strong",
};
const CHOSEN = "border-surface bg-brand text-on-brand";

const toLatLng = ({ latitude, longitude }: Point) => ({ lat: latitude, lng: longitude });

/** The job map on Google Maps. Google's markers bring the keyboard along: Tab to the pins, arrow keys between them, Enter. */
export const createGoogleCanvas: CreateJobCanvas = async (element, { region, dark, onRest, onChoose, onBroken }) => {
  await loadGoogleMaps();
  const [{ Map: GoogleMap, Circle }, { AdvancedMarkerElement }] = await Promise.all([
    google.maps.importLibrary("maps") as Promise<google.maps.MapsLibrary>,
    google.maps.importLibrary("marker") as Promise<google.maps.MarkerLibrary>,
  ]);
  const map = new GoogleMap(element, {
    center: toLatLng(region),
    zoom: 7,
    mapId: MAP_ID,
    colorScheme: dark ? "DARK" : "LIGHT",
    disableDefaultUI: true,
    zoomControl: true,
    // Buttons to move the map, for people who cannot drag it
    cameraControl: true,
    clickableIcons: false,
  });
  leaveRoomToScroll(map, element);
  map.fitBounds(toBounds(region), 0);

  const markers = new Map<string, { marker: google.maps.marker.AdvancedMarkerElement; pill: HTMLElement }>();
  const circles = new Map<string, google.maps.Circle>();
  let visitorMarker: google.maps.marker.AdvancedMarkerElement | null = null;

  const resting = map.addListener("idle", () => {
    const bounds = map.getBounds();
    const size = { width: element.clientWidth, height: element.clientHeight };
    // Without a size the map is hidden: it shows nothing that could be searched
    if (!bounds || !size.width || !size.height) return;
    const { north, south, east, west } = bounds.toJSON();
    onRest({ latitude: (north + south) / 2, longitude: (east + west) / 2, latitudeDelta: north - south, longitudeDelta: east - west }, size);
  });
  const stopListening = onMapsRefused(onBroken);

  function addMarker(id: string) {
    const pill = document.createElement("span");
    // 44 px high to touch, 36 to see
    const content = document.createElement("div");
    content.className = "py-1";
    content.append(pill);
    // The marker's own label says all of it
    content.ariaHidden = "true";
    const marker = new AdvancedMarkerElement({ map, content, gmpClickable: true, anchorLeft: "-50%", anchorTop: "-50%" });
    marker.addEventListener("gmp-click", () => onChoose(id));
    return { marker, pill };
  }

  return {
    show: (next) => map.fitBounds(toBounds(next), 0),
    setPins(pins) {
      const kept = new Set(pins.map(({ id }) => id));
      for (const [id, { marker }] of markers) {
        if (kept.has(id)) continue;
        marker.map = null;
        markers.delete(id);
      }
      // A pin that stays keeps its element, and with it the keyboard focus
      for (const { id, text, label, look, chosen, ...point } of pins) {
        const { marker, pill } = markers.get(id) ?? addMarker(id);
        markers.set(id, { marker, pill });
        pill.textContent = text;
        pill.className = `${PIN} ${chosen ? CHOSEN : LOOK[look]}`;
        marker.position = toLatLng(point);
        marker.title = label;
        marker.ariaLabel = label;
        marker.zIndex = chosen ? 2 : 1;
      }
    },
    setAreas(points) {
      const byKey = new Map(points.map((point) => [`${point.latitude},${point.longitude}`, point]));
      for (const [key, circle] of circles) {
        if (byKey.has(key)) continue;
        circle.setMap(null);
        circles.delete(key);
      }
      for (const [key, point] of byKey) {
        if (circles.has(key)) continue;
        const color = getComputedStyle(element).getPropertyValue("--token-text-place").trim() || "#1F6480";
        circles.set(key, new Circle({ map, center: toLatLng(point), radius: AREA_RADIUS_METRES, strokeColor: color, strokeWeight: 1.5, fillColor: color, fillOpacity: 0.15, clickable: false }));
      }
    },
    setVisitor(visitor) {
      if (visitorMarker) visitorMarker.map = null;
      visitorMarker = null;
      if (!visitor) return;
      const dot = document.createElement("span");
      dot.className = "block size-4.5 rounded-full border-3 border-white bg-brand shadow-[0_0_0_6px_rgba(36,87,245,0.2)]";
      visitorMarker = new AdvancedMarkerElement({ map, content: dot, position: toLatLng(visitor), title: visitor.label, anchorLeft: "-50%", anchorTop: "-50%", zIndex: 0 });
    },
    focusPin: (id) => markers.get(id)?.marker.focus(),
    destroy() {
      stopListening();
      resting.remove();
      for (const { marker } of markers.values()) marker.map = null;
      for (const circle of circles.values()) circle.setMap(null);
      if (visitorMarker) visitorMarker.map = null;
      element.replaceChildren();
    },
  };
};
