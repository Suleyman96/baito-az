"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type Ref } from "react";
import { buttonClass, noticeClass } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import { t } from "@/lib/format";
import { isOnePlace, regionOf, type MapSize, type Region } from "@/lib/map/areas";
import type { CreateJobCanvas, JobCanvas } from "@/lib/map/canvas";
import { groupWorkers, toWorkerPinViews, workersRegion, type WorkerMapTexts, type WorkerPin } from "@/lib/map/workers";

type WorkerMapProps = { lang: Locale; texts: WorkerMapTexts; /** At least one */ pins: WorkerPin[] };

const ROWS = 20;

/**
 * Job seekers on a map, each with their profession, and the same people in a list. Unlike the job map it has everyone
 * from the start, so moving it searches nothing. Without a map the list stays.
 */
export function WorkerMap({ lang, texts, pins }: WorkerMapProps) {
  const { map: m, workerMap: w } = texts;
  const [broken, setBroken] = useState(false);
  const [pointedAt, setPointedAt] = useState<string | null>(null);
  const [count, setCount] = useState(ROWS);

  return (
    <div className="relative gap-7 max-lg:space-y-4 lg:flex lg:flex-row-reverse lg:items-start">
      {broken ? (
        <div role="status" className={`${noticeClass.info} lg:flex-1`}>
          <p className="font-bold text-foreground">{m.unavailable}</p>
          <p>{w.unavailableText}</p>
        </div>
      ) : (
        <MapOfWorkers lang={lang} texts={texts} pins={pins} pointedAt={pointedAt} onBroken={() => setBroken(true)} />
      )}
      <section className="min-w-0 lg:flex-1">
        <h2 className="text-title lg:text-heading">{t(w.found, { count: pins.length })}</h2>
        <ul className="grid">
          {pins.slice(0, count).map((pin) => (
            <li
              key={pin.id}
              className="border-b border-line"
              onMouseEnter={() => setPointedAt(pin.id)}
              onMouseLeave={() => setPointedAt(null)}
              onFocus={() => setPointedAt(pin.id)}
              onBlur={() => setPointedAt(null)}
            >
              <WorkerLink lang={lang} pin={pin} />
            </li>
          ))}
        </ul>
        {count < pins.length && (
          <button type="button" onClick={() => setCount(count + ROWS)} className={`${buttonClass.secondary} mt-4 w-full`}>
            {m.more}
          </button>
        )}
      </section>
    </div>
  );
}

function WorkerLink({ lang, pin }: { lang: Locale; pin: WorkerPin }) {
  return (
    <Link href={`/${lang}/workers/${pin.id}`} className="group flex min-h-11 flex-wrap items-baseline justify-between gap-x-3 rounded-small py-3 focus-visible:outline-2 focus-visible:outline-accent">
      <span className="min-w-0 break-words text-body-strong group-hover:text-brand">{pin.profession}</span>
      <span className="text-small font-bold text-token-text-place">{pin.place}</span>
    </Link>
  );
}

function MapOfWorkers({ lang, texts, pins, pointedAt, onBroken }: WorkerMapProps & { pointedAt: string | null; onBroken: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const chosenBox = useRef<HTMLElement>(null);
  const [canvas, setCanvas] = useState<JobCanvas | null>(null);
  const [visible, setVisible] = useState<{ region: Region; size: MapSize } | null>(null);
  const [chosenIds, setChosenIds] = useState<string[]>([]);

  const chosen = pins.filter(({ id }) => chosenIds.includes(id));
  const groups = useMemo(() => (visible ? groupWorkers(pins, visible.region, visible.size) : []), [pins, visible]);

  const onChoose = useEffectEvent((id: string) => {
    const group = groups.find((each) => each.id === id);
    if (!group) return;
    if (group.pins.length > 1 && !isOnePlace(group.pins)) {
      setChosenIds([]);
      canvas?.show(regionOf(group.pins.map(({ position }) => position)));
    } else {
      setChosenIds(group.pins.map((pin) => pin.id));
    }
  });
  const breakDown = useEffectEvent(onBroken);
  const open = useEffectEvent((create: CreateJobCanvas, element: HTMLElement) =>
    create(element, {
      region: workersRegion(pins),
      texts: texts.mapControls,
      label: texts.map.asMap,
      onRest: (region, size) => setVisible({ region, size }),
      onChoose: (id) => onChoose(id),
      onBroken: () => breakDown(),
    }),
  );

  useEffect(() => {
    let left = false;
    let made: JobCanvas | null = null;
    // The code of the map is loaded only here, when a map is really opened
    import("@/lib/map/job-canvas")
      .then(async ({ createJobCanvas }) => {
        if (left || !box.current) return;
        made = await open(createJobCanvas, box.current);
        if (left) made.destroy();
        else setCanvas(made);
      })
      .catch(() => !left && breakDown());
    return () => {
      left = true;
      made?.destroy();
      setCanvas(null);
    };
  }, []);

  const views = useMemo(() => toWorkerPinViews(groups, [...chosenIds, ...(pointedAt ? [pointedAt] : [])], texts), [groups, chosenIds, pointedAt, texts]);
  useEffect(() => canvas?.setPins(views), [canvas, views]);

  // The card takes the keyboard focus and gives it back to its pin
  const chosenKey = chosenIds.join();
  useEffect(() => {
    if (!chosenKey) return;
    chosenBox.current?.focus({ preventScroll: true });
    chosenBox.current?.scrollIntoView({ block: "nearest" });
  }, [chosenKey]);

  function close() {
    const pin = groups.find((group) => group.pins.some(({ id }) => chosenIds.includes(id)));
    setChosenIds([]);
    if (pin) canvas?.focusPin(pin.id);
  }

  return (
    <section aria-label={texts.workerMap.label} className="relative h-[calc(100dvh-25rem)] min-h-[min(24rem,70dvh)] overflow-hidden rounded-card border border-line bg-surface-2 lg:sticky lg:top-23 lg:h-[clamp(min(28rem,70dvh),100dvh-14rem,48rem)] lg:flex-1">
      <div ref={box} className="absolute inset-0" />
      {chosen.length > 0 && <ChosenWorkers ref={chosenBox} lang={lang} texts={texts} pins={chosen} onClose={close} />}
    </section>
  );
}

/** Over the bottom of the map, as on the job map: the person of the chosen pin, or everyone of one village. */
function ChosenWorkers({ ref, lang, texts, pins, onClose }: WorkerMapProps & { ref: Ref<HTMLElement>; onClose: () => void }) {
  const { map: m, workerMap: w } = texts;
  const [first, ...others] = pins;
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="chosen-workers"
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="absolute inset-x-3 bottom-7 z-10 max-h-[70%] scroll-mb-24 overflow-y-auto rounded-card bg-surface p-3 pr-13 shadow-[0_8px_28px_rgba(11,27,51,0.25)] outline-none focus-visible:outline-2 focus-visible:outline-accent lg:inset-x-4 lg:scroll-mb-8 lg:p-4 lg:pr-14"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label={m.close}
        className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
      >
        <X className="size-5" aria-hidden />
      </button>
      <h2 id="chosen-workers" className="break-words text-body-strong">
        {others.length === 0 ? first.profession : t(w.samePlace, { count: pins.length })}
      </h2>
      {others.length === 0 ? (
        <p className="break-words text-small text-muted">{first.place}</p>
      ) : (
        <ul className="mt-1">
          {pins.map((pin) => (
            <li key={pin.id} className="border-t border-line first:border-t-0">
              <WorkerLink lang={lang} pin={pin} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-1 text-small text-token-text-place">{w.approximateNote}</p>
      {others.length === 0 && (
        <Link href={`/${lang}/workers/${first.id}`} className={`${buttonClass.primary} mt-2 min-h-11! px-4! text-label`}>
          {w.openProfile}
        </Link>
      )}
    </section>
  );
}
