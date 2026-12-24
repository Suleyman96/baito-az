"use client";

import type { UserPosition } from "@baito/contracts";
import { useEffect, useState } from "react";
import { buttonClass, noticeClass } from "@/components/ui";
import { fetchNearest } from "@/lib/map/api";
import type { ListedJob } from "@/lib/map/jobs";
import { MapJobRows, type RowContext } from "./MapJobRows";

/** Without a map: all jobs of the search, nearest first, page by page. Give it a key of the filters and the position. */
export function NearestJobs({ filters, position, ...context }: RowContext & { filters: string; position: UserPosition }) {
  const { texts } = context;
  const [jobs, setJobs] = useState<ListedJob[]>([]);
  // null: that was all
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  // Counts up to ask for the next page, or for the same one again
  const [request, setRequest] = useState({ number: 0, cursor: null as string | null });

  useEffect(() => {
    const abort = new AbortController();
    fetchNearest(filters, position, request.cursor, abort.signal).then(
      ({ items, nextCursor }) => {
        setJobs((known) => (request.cursor ? [...known, ...items] : items));
        setCursor(nextCursor);
        setState("ready");
      },
      () => !abort.signal.aborted && setState("failed"),
    );
    return () => abort.abort();
  }, [filters, position, request]);

  function load(next: string | null) {
    setState("loading");
    setRequest(({ number }) => ({ number: number + 1, cursor: next }));
  }

  const more =
    state === "failed" ? (
      <div role="alert" className={`${noticeClass.error} mt-4 flex flex-wrap items-center justify-between gap-3`}>
        {texts.map.failed}
        <button type="button" onClick={() => load(request.cursor)} className={buttonClass.small}>
          {texts.retry}
        </button>
      </div>
    ) : state === "loading" ? (
      <p role="status" className="py-4 text-muted">
        {texts.loading}
      </p>
    ) : jobs.length === 0 ? (
      <p className="py-10 text-title">{texts.noResults}</p>
    ) : cursor ? (
      <button type="button" onClick={() => load(cursor)} className={`${buttonClass.secondary} mt-4 w-full`}>
        {texts.map.more}
      </button>
    ) : null;

  return (
    <section>
      <h2 className="text-title lg:text-heading">{texts.map.nearest}</h2>
      <MapJobRows {...context} jobs={jobs} more={more} />
    </section>
  );
}
