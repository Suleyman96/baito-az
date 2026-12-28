"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Point } from "@/lib/geo";
import type { PinMap, PinMapOptions } from "@/lib/map/pin-map";

/**
 * Opens a map in the element with the ref `box`, and closes it with the component. Another `place` is another map.
 * The code of the map is loaded only here. `failed`: it cannot open, or broke.
 */
export function usePinMap(place: string, options: () => PinMapOptions) {
  const box = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<PinMap | null>(null);
  const [failed, setFailed] = useState(false);
  const read = useEffectEvent(options);
  // As the component is when the visitor puts the pin, not as it was when the map opened
  const onPin = useEffectEvent((point: Point) => options().onPin?.(point));

  useEffect(() => {
    let left = false;
    let made: PinMap | null = null;
    const close = () => {
      left = true;
      made?.destroy();
      setMap(null);
    };
    const fail = () => {
      if (left) return;
      close();
      setFailed(true);
    };
    import("@/lib/map/pin-map")
      .then(async ({ createPinMap }) => {
        if (left || !box.current) return;
        const opened = read();
        made = await createPinMap(box.current, { ...opened, onPin: opened.onPin && ((point) => onPin(point)) }, fail);
        if (left) made.destroy();
        else setMap(made);
      })
      .catch(fail);
    return () => {
      if (!left) close();
    };
  }, [place]);

  return { box, map, failed };
}
