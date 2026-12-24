import type { BodyOf } from "@baito/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/api";
import { useSession } from "@/auth/session";

const reviewsKey = ["me", "reviews"];

/** What the user received and wrote, and whom they can still review */
export function useMyReviews() {
  return useQuery({
    queryKey: reviewsKey,
    queryFn: ({ signal }) => api("getMyReviews", { signal }),
    enabled: useSession().status === "user",
    // An employer may have completed a job since
    staleTime: 0,
  });
}

export function useSendReview() {
  const queryClient = useQueryClient();
  return async (body: BodyOf<"createReview">) => {
    try {
      return await api("createReview", { body });
    } finally {
      // Also after a failure: the review may have arrived although its answer did not
      queryClient.invalidateQueries({ queryKey: reviewsKey });
    }
  };
}
