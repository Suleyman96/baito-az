import type { BodyOf } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useRef } from "react";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import type { AnswerOf, OwnSentOffer } from "@/api/responses";
import { useSession } from "@/auth/session";
import { meKey } from "@/me/queries";
import { notificationsKey } from "@/notifications/queries";
import { workerKey } from "@/workers/queries";

const sentOffersKey = ["me", "sent-offers"];
const workerOffersKey = ["me", "worker-offers"];
type SentOfferPages = InfiniteData<AnswerOf<"getSentOffers">>;

/** The offers the employer sent, newest first. The server counts their answers as seen from then on, so only a screen that shows them asks */
export function useSentOffers() {
  const queryClient = useQueryClient();
  // The server says "new" once; the mark stays for as long as the screen is open
  const newIds = useRef(new Set<string>());
  return useInfiniteQuery({
    queryKey: sentOffersKey,
    // Never cancelled: the server would have counted the answers as seen, and nobody would have been shown them
    queryFn: async ({ pageParam }) => {
      const page = await api("getSentOffers", { query: { cursor: pageParam } });
      const arrived = page.items.filter((offer) => offer.isNew);
      for (const { id } of arrived) newIds.current.add(id);
      if (arrived.length > 0) {
        // Their notifications are read now, too
        queryClient.invalidateQueries({ queryKey: meKey });
        queryClient.invalidateQueries({ queryKey: notificationsKey });
        queryClient.invalidateQueries({ queryKey: workerOffersKey });
      }
      return { ...page, items: page.items.map((offer) => ({ ...offer, isNew: newIds.current.has(offer.id) })) };
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    // A new offer moves the pages while the user scrolls, so one can come twice
    select: ({ pages }) => [
      ...new Map(pages.flatMap((page) => page.items).map((offer) => [offer.id, offer])).values(),
    ],
    enabled: useSession().status === "user",
    staleTime: 0,
  });
}

export function useIsEmployer() {
  const session = useSession();
  return session.status === "user" && session.account.role === "EMPLOYER";
}

/** What was already sent to this person, and what can still be. It marks nothing as seen */
export function useWorkerOffers(workerId: string) {
  return useQuery({
    queryKey: [...workerOffersKey, workerId],
    queryFn: ({ signal }) => api("getWorkerOffers", { params: { id: workerId }, signal }),
    enabled: useIsEmployer(),
    staleTime: 0,
  });
}

export function useSendOffer(workerId: string) {
  const queryClient = useQueryClient();
  const reloadOffers = () => queryClient.invalidateQueries({ queryKey: workerOffersKey });
  return async (body: BodyOf<"sendOffer">) => {
    try {
      const offer = await api("sendOffer", { params: { id: workerId }, body });
      reloadOffers();
      // Loading the list marks answers as seen, so it waits until it is looked at
      queryClient.invalidateQueries({ queryKey: sentOffersKey, refetchType: "none" });
      return offer;
    } catch (error) {
      // What the form knew about the jobs, the waiting offers or the profile was out of date
      if (error instanceof ApiError && ["NOT_FOUND", "CONFLICT", "VALIDATION"].includes(error.code)) {
        reloadOffers();
        if (error.code === "NOT_FOUND") queryClient.invalidateQueries({ queryKey: workerKey(workerId) });
      }
      throw error;
    }
  };
}

/** Calls off an accepted offer */
export function useCancelSentOffer() {
  const queryClient = useQueryClient();
  const reloadOffers = () => queryClient.invalidateQueries({ queryKey: workerOffersKey });
  return useMutation({
    mutationFn: (id: string) => api("cancelSentOffer", { params: { id } }),
    onSuccess: (offer) => {
      const replace = (item: OwnSentOffer) => (item.id === offer.id ? { ...offer, isNew: item.isNew } : item);
      queryClient.setQueryData<SentOfferPages>(
        sentOffersKey,
        (data) => data && { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map(replace) })) },
      );
      queryClient.setQueriesData<AnswerOf<"getWorkerOffers">>(
        { queryKey: workerOffersKey },
        (data) => data && { ...data, offers: data.offers.map(replace) },
      );
      reloadOffers();
      for (const queryKey of [meKey, ["me", "hires"], ["me", "chats"]]) queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => {
      // The other side cancelled it, or the work has started
      if (!(error instanceof ApiError) || !["NOT_FOUND", "CONFLICT"].includes(error.code)) return;
      reloadOffers();
      queryClient.invalidateQueries({ queryKey: sentOffersKey });
    },
  });
}
