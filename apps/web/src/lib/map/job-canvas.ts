import { Marker } from "maplibre-gl";
import { toBounds, type Region } from "./areas";
import type { CreateJobCanvas, PinView } from "./canvas";
import { drawAreas, openMap, toLngLat } from "./maplibre";

const PIN = "block h-9 max-w-44 truncate rounded-full border-2 px-3 text-small leading-8 font-extrabold shadow-[0_3px_10px_rgba(11,27,51,0.25)]";
const LOOK: Record<PinView["look"], string> = {
  exact: "border-surface bg-surface text-foreground",
  // Also without color it is another kind of pin: "≈" and a broken line
  approximate: "border-dashed border-token-text-place bg-surface text-token-text-place",
  group: "border-surface bg-token-action-strong text-token-on-action-strong",
};
const CHOSEN = "border-surface bg-brand text-on-brand";

const toLngLatBounds = (region: Region): [number, number, number, number] => {
  const { north, south, east, west } = toBounds(region);
  return [west, south, east, north];
};

/** The map of jobs, or of job seekers. Its pins are buttons: Tab goes through those that the map shows, Enter opens one. */
export const createJobCanvas: CreateJobCanvas = async (element, { region, texts, label, onRest, onChoose, onBroken }) => {
  const { map, destroy } = await openMap(element, { bounds: toLngLatBounds(region), texts, label, zoomButtons: true, leaveRoomToScroll: "short", onBroken });
  const setAreas = drawAreas(map);
  const markers = new Map<string, { marker: Marker; button: HTMLButtonElement; pill: HTMLElement }>();
  let visitorMarker: Marker | null = null;

  /** Pins around the visible part are there already, for the next move. The keyboard must not get lost among them. */
  function skipHiddenPins() {
    const visible = map.getBounds();
    for (const { marker, button } of markers.values()) button.tabIndex = visible.contains(marker.getLngLat()) ? 0 : -1;
  }

  function rest() {
    const size = { width: element.clientWidth, height: element.clientHeight };
    // Without a size the map is hidden: it shows nothing that could be searched
    if (!size.width || !size.height) return;
    skipHiddenPins();
    const [[west, south], [east, north]] = map.getBounds().toArray();
    onRest({ latitude: (north + south) / 2, longitude: (east + west) / 2, latitudeDelta: north - south, longitudeDelta: east - west }, size);
  }
  // Also after another size of the window
  map.on("moveend", rest);
  rest();

  function addMarker(id: string) {
    const button = document.createElement("button");
    button.type = "button";
    // 44 px high to touch, 36 to see
    button.className = "cursor-pointer rounded-full py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
    const pill = document.createElement("span");
    button.append(pill);
    button.addEventListener("click", () => onChoose(id));
    return { marker: new Marker({ element: button }), button, pill };
  }

  return {
    show: (next) => void map.fitBounds(toLngLatBounds(next), { linear: true, duration: 500 }),
    setPins(pins) {
      const kept = new Set(pins.map(({ id }) => id));
      for (const [id, { marker }] of markers) {
        if (kept.has(id)) continue;
        marker.remove();
        markers.delete(id);
      }
      // A pin that stays keeps its element, and with it the keyboard focus
      for (const { id, text, label, look, chosen, ...point } of pins) {
        const known = markers.get(id);
        const { marker, button, pill } = known ?? addMarker(id);
        pill.textContent = text;
        pill.className = `${PIN} ${chosen ? CHOSEN : LOOK[look]}`;
        button.title = label;
        button.ariaLabel = label;
        button.style.zIndex = chosen ? "2" : "1";
        marker.setLngLat(toLngLat(point));
        if (known) continue;
        marker.addTo(map);
        markers.set(id, { marker, button, pill });
      }
      skipHiddenPins();
    },
    setAreas,
    setVisitor(visitor) {
      visitorMarker?.remove();
      visitorMarker = null;
      if (!visitor) return;
      const dot = document.createElement("span");
      dot.className = "block size-4.5 rounded-full border-3 border-white bg-brand shadow-[0_0_0_6px_rgba(36,87,245,0.2)]";
      dot.role = "img";
      dot.title = visitor.label;
      dot.ariaLabel = visitor.label;
      visitorMarker = new Marker({ element: dot }).setLngLat(toLngLat(visitor)).addTo(map);
    },
    focusPin: (id) => markers.get(id)?.button.focus(),
    destroy,
  };
};
