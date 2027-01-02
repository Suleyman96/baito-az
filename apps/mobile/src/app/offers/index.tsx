import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { ReceivedOffer } from "@/api/responses";
import { SeekerOnly } from "@/auth/seeker-only";
import { useSession } from "@/auth/session";
import { MessageButton } from "@/chats/message-button";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { LoginPrompt } from "@/components/login-prompt";
import { PagedScreen } from "@/components/paged-screen";
import { Screen } from "@/components/screen";
import { useStrings } from "@/i18n";
import { CancelOfferButton } from "@/offers/cancel-offer-button";
import { employerName, OfferDetails } from "@/offers/offer-details";
import { useOffers } from "@/offers/queries";
import { ReportButton } from "@/reports/report-button";
import { useTheme } from "@/theme/theme";

export default function OffersScreen() {
  return (
    <SeekerOnly instead="/sent-offers">
      <OffersContent />
    </SeekerOnly>
  );
}

function OffersContent() {
  const { offers } = useStrings();
  return useSession().status === "user" ? (
    <Offers />
  ) : (
    <Screen back title={offers.title}>
      <LoginPrompt icon="briefcase" text={offers.guestText} />
    </Screen>
  );
}

function Offers() {
  const { offers: texts } = useStrings();
  const router = useRouter();
  return (
    <PagedScreen
      back
      title={texts.title}
      list={useOffers()}
      keyOf={({ id }) => id}
      renderItem={(offer) => <OfferCard offer={offer} />}
      empty={
        <EmptyState
          icon="briefcase"
          title={texts.emptyTitle}
          text={texts.emptyText}
          action={{ label: texts.openProfile, onPress: () => router.push("/work-profile") }}
        />
      }
    />
  );
}

function OfferCard({ offer }: { offer: ReceivedOffer }) {
  const { offers: texts, applications } = useStrings();
  const router = useRouter();
  const { colors } = useTheme();
  const { id, job, status, employer, canCancel } = offer;
  const name = employerName(offer);
  return (
    <View style={[styles.card, { borderBottomColor: colors.borderSubtle }]}>
      <OfferDetails offer={offer} />
      {status === "PENDING" && (
        <Button
          variant="strong"
          label={texts.answer}
          accessibilityLabel={`${texts.answer}: ${name}`}
          onPress={() => router.push({ pathname: "/offers/[id]", params: { id } })}
        />
      )}
      {status === "ACCEPTED" && <MessageButton userId={employer.id} name={name} />}
      <View style={styles.links}>
        {job?.open && (
          <Button
            variant="link"
            label={applications.openJob}
            accessibilityLabel={`${applications.openJob}: ${job.title}`}
            onPress={() => router.push({ pathname: "/job/[id]", params: { id: job.id } })}
          />
        )}
        {canCancel && <CancelOfferButton offerId={id} name={name} />}
        <ReportButton targetType="OFFER" targetId={id} subject={name} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.xs, borderBottomWidth: 1 },
  links: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg },
});
