import { useFocusEffect, useRouter } from "expo-router";
import { useCallback } from "react";

import { useSession } from "@/auth/session";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";
import { SentOfferCard } from "@/offers/sent-offer-card";
import { useIsEmployer, useSentOffers } from "@/offers/sent-queries";

/** The offers the employer sent */
export default function SentOffersScreen() {
  const { workers } = useStrings();
  const isUser = useSession().status === "user";
  if (useIsEmployer()) return <SentOffers />;
  return (
    <Screen back title={workers.sentTitle}>
      {isUser ? (
        <EmptyState icon="send" title={workers.offer.employersOnly} text={workers.offer.employersOnlyText} />
      ) : (
        <LoginPrompt icon="send" text={workers.sent.guestText} />
      )}
    </Screen>
  );
}

function SentOffers() {
  const { workers: texts } = useStrings();
  const router = useRouter();
  const list = useSentOffers();
  const { refetch } = list;
  // Also after coming back from a profile or a conversation. The first load is not asked for twice
  useFocusEffect(useCallback(() => void refetch({ cancelRefetch: false }), [refetch]));
  return (
    <PagedScreen
      back
      title={texts.sentTitle}
      list={list}
      keyOf={({ id }) => id}
      renderItem={(offer) => <SentOfferCard offer={offer} />}
      empty={
        <EmptyState
          icon="send"
          title={texts.sent.emptyTitle}
          text={texts.sent.emptyText}
          action={{ label: texts.offer.browse, onPress: () => router.push("/workers") }}
        />
      }
    />
  );
}
