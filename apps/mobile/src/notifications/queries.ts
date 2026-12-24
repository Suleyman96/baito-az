import type { BodyOf, Me } from "@baito/contracts";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from "@tanstack/react-query";

import { api } from "@/api";
import type { AnswerOf, OwnNotification } from "@/api/responses";
import { useSession } from "@/auth/session";
import { meKey, useMe } from "@/me/queries";

export const notificationsKey = ["me", "notifications"];
type NotificationPages = InfiniteData<AnswerOf<"getNotifications">>;

const setUnread = (queryClient: QueryClient, unreadNotifications: number) =>
  queryClient.setQueryData<Me>(meKey, (me) => me && { ...me, unreadNotifications });

export const useUnreadCount = () => useMe().data?.unreadNotifications ?? 0;

/** New notifications move the pages while the user scrolls, so one can come twice */
const joinPages = ({ pages }: NotificationPages): OwnNotification[] => [
  ...new Map(pages.flatMap((page) => page.items).map((item) => [item.id, item])).values(),
];

/** What happened, newest first. Loading the list marks nothing as read */
export function useNotifications() {
  const queryClient = useQueryClient();
  return useInfiniteQuery({
    queryKey: notificationsKey,
    queryFn: async ({ pageParam, signal }) => {
      const page = await api("getNotifications", { query: { cursor: pageParam }, signal });
      setUnread(queryClient, page.unreadCount);
      return page;
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    select: joinPages,
    enabled: useSession().status === "user",
    staleTime: 0,
  });
}

/** Marks some notifications as read, or all. The list shows it at once, and the truth again if that fails */
export function useReadNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: BodyOf<"readNotifications">) => api("readNotifications", { body }),
    onMutate: (body) => {
      const isRead = (id: string) => "all" in body || body.ids.includes(id);
      queryClient.setQueryData<NotificationPages>(
        notificationsKey,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              items: page.items.map((item) => (isRead(item.id) ? { ...item, read: true } : item)),
            })),
          },
      );
    },
    onSuccess: ({ unreadCount }) => setUnread(queryClient, unreadCount),
    onError: () => queryClient.invalidateQueries({ queryKey: notificationsKey }),
  });
}
