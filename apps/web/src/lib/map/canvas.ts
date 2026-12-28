import type { Dictionary } from "@/i18n/dictionaries";
import type { Point } from "@/lib/geo";
import type { MapSize, Region } from "./areas";

// What the job map needs from a map library. job-canvas.ts does it with MapLibre; everything the map decides is outside
// of it, so it can be tested without a map

/** The map's own buttons and hints */
export type MapControlTexts = Dictionary["mapControls"];

export type PinView = Point & {
  /** The id of the job, or of the first job of a group */
  id: string;
  text: string;
  /** For screen readers: job, pay and place */
  label: string;
  look: "exact" | "approximate" | "group";
  chosen: boolean;
};

export type JobCanvasOptions = {
  region: Region;
  texts: MapControlTexts;
  /** What a screen reader calls the map itself */
  label: string;
  /** The map came to rest, after the first drawing too */
  onRest: (region: Region, size: MapSize) => void;
  onChoose: (pinId: string) => void;
  /** The map is broken for good */
  onBroken: () => void;
};

export type JobCanvas = {
  show: (region: Region) => void;
  setPins: (pins: PinView[]) => void;
  /** Circles around the points of jobs whose place is not exact */
  setAreas: (points: Point[]) => void;
  setVisitor: (visitor: (Point & { label: string }) | null) => void;
  focusPin: (id: string) => void;
  destroy: () => void;
};

export type CreateJobCanvas = (element: HTMLElement, options: JobCanvasOptions) => Promise<JobCanvas>;
