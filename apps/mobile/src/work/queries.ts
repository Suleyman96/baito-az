import { useInfiniteQuery } from "@tanstack/react-query";

import { api } from "@/api";
import { useSession } from "@/auth/session";

export type WorkView = "current" | "past";

/** The jobs the user was hired for. The numbers of both views and the agreements without a job come with the first page */
export function useWork(view: WorkView) {
  return useInfiniteQuery({
    queryKey: ["me", "work", view],
    queryFn: ({ pageParam, signal }) => api("getWork", { query: { view, cursor: pageParam }, signal }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: ({ pages }) => ({
      items: pages.flatMap((page) => page.items),
      currentCount: pages[0]?.currentCount ?? 0,
      pastCount: pages[0]?.pastCount ?? 0,
      agreements: pages[0]?.agreements ?? [],
    }),
    enabled: useSession().status === "user",
    // An employer may have hired them or completed a job since
    staleTime: 0,
  });
}
