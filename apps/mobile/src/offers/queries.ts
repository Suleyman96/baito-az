import type { BodyOf } from "@baito/contracts";
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { ApiError } from "@/api/errors";
import type { AnswerOf, ReceivedOffer } from "@/api/responses";
import { useSession } from "@/auth/session";
import { meKey } from "@/me/queries";
import { notificationsKey } from "@/notifications/queries";

const offersKey = ["me", "offers"];
type OfferPages = InfiniteData<AnswerOf<"getOffers">>;

/** Keeps what the list shows in step with the server */
const replaceOffer = (queryClient: QueryClient, offer: ReceivedOffer) =>
  queryClient.setQueryData<OfferPages>(
    offersKey,
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.map((item) => (item.id === offer.id ? offer : item)),
        })),
      },
  );

/** The offers the user received, newest first. The server counts them as seen from then on, so only a screen that shows them asks */
export function useOffers() {
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: offersKey,
    queryFn: async ({ pageParam, signal }) => {
      const page = await api("getOffers", { query: { cursor: pageParam }, signal });
      if (page.items.some((offer) => offer.isNew)) {
        // Their notifications are read now, too
        queryClient.invalidateQueries({ queryKey: meKey });
        queryClient.invalidateQueries({ queryKey: notificationsKey });
      }
      return page;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: ({ pages }) => pages.flatMap((page) => page.items),
    enabled: useSession().status === "user",
  });
}

/** Sends the answer to an offer */
export function useReplyToOffer(id: string) {
  const queryClient = useQueryClient();
  return async (body: BodyOf<"replyToOffer">) => {
    try {
      const offer = await api("replyToOffer", { params: { id }, body });
      replaceOffer(queryClient, offer);
      queryClient.invalidateQueries({ queryKey: ["me", "work"] });
      return offer;
    } catch (error) {
      // Answered on the website or withdrawn meanwhile
      if (error instanceof ApiError && ["NOT_FOUND", "CONFLICT"].includes(error.code)) {
        queryClient.invalidateQueries({ queryKey: offersKey });
      }
      throw error;
    }
  };
}

/** Calls off an accepted offer */
export function useCancelOffer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api("cancelOffer", { params: { id } }),
    onSuccess: (offer) => {
      replaceOffer(queryClient, offer);
      queryClient.invalidateQueries({ queryKey: ["me", "work"] });
    },
    onError: (error) => {
      // The other side cancelled it, or the work has started
      if (error instanceof ApiError && ["NOT_FOUND", "CONFLICT"].includes(error.code)) {
        queryClient.invalidateQueries({ queryKey: offersKey });
      }
    },
  });
}
