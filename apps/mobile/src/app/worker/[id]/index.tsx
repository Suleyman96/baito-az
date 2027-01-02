import type { WorkerDetail } from "@baito/contracts";
import { spacing } from "@baito/tokens";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";

import { ApiError } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useRequireLogin } from "@/auth/require-login";
import { useSession } from "@/auth/session";
import { useChats } from "@/chats/queries";
import { MessageButton } from "@/chats/message-button";
import { Button } from "@/components/button";
import { EmptyState } from "@/components/empty-state";
import { FormSection } from "@/components/form-section";
import { LoadProblem, OfflineNotice } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { Avatar } from "@/me/avatar";
import { useMe } from "@/me/queries";
import { SentOfferCard } from "@/offers/sent-offer-card";
import { useIsEmployer, useWorkerOffers } from "@/offers/sent-queries";
import { ReportButton } from "@/reports/report-button";
import { useTheme } from "@/theme/theme";
import { formatAverage, formatRecord } from "@/workers/format-worker";
import { useProfessionName } from "@/workers/professions";
import { useWorker } from "@/workers/queries";
import { WorkerLinks, WorkerProfile } from "@/workers/worker-profile";
import { WorkerReviews } from "@/workers/worker-reviews";

/** The public profile of a worker */
export default function WorkerScreen() {
  const { id } = useLocalSearchParams<"/worker/[id]">();
  const { workers } = useStrings();
  const router = useRouter();
  const online = useIsOnline();
  const { colors } = useTheme();
  const { data, error, isLoading, refetch } = useWorker(id);
  const offers = useWorkerOffers(id);
  const isEmployer = useIsEmployer();
  const [refreshing, setRefreshing] = useState(false);

  async function refresh() {
    setRefreshing(true);
    if (online) await Promise.all([refetch(), isEmployer && offers.refetch()]);
    setRefreshing(false);
  }

  return (
    <Screen
      back
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.actionPrimary}
          colors={[colors.actionPrimary]}
          progressBackgroundColor={colors.surface}
        />
      }
    >
      {error instanceof ApiError && error.code === "NOT_FOUND" ? (
        <EmptyState
          icon="person"
          title={workers.profile.notFound}
          action={{ label: workers.offer.browse, onPress: () => router.replace("/workers") }}
        />
      ) : data ? (
        <Worker worker={data} />
      ) : (
        <LoadProblem error={error} loading={online && isLoading} onRetry={refetch} />
      )}
    </Screen>
  );
}

function Worker({ worker }: { worker: WorkerDetail }) {
  const strings = useStrings();
  const { profile: texts } = strings.workers;
  const session = useSession();
  const isEmployer = useIsEmployer();
  const professionName = useProfessionName();
  const { id, name, avatar, rating, completedJobs, memberSince, profile, socialLinks } = worker;
  const average = formatAverage(rating, strings);
  const record = formatRecord({ experienceYears: profile?.experienceYears ?? null, completedJobs }, strings);
  const isOwner = session.status === "user" && session.account.id === id;

  return (
    <>
      <OfflineNotice />
      <View style={styles.head}>
        <Avatar name={name} image={avatar} size={76} />
        <View style={styles.names}>
          <Text variant="heading" accessibilityRole="header">
            {name}
          </Text>
          {profile && <Text variant="bodyStrong">{professionName(profile.primaryProfession)}</Text>}
          {average && (
            <Text variant="small" color="textSecondary">
              {`★ ${average} / 5 · ${fill(strings.reviews.count, { count: rating.count })}`}
            </Text>
          )}
          {record !== "" && (
            <Text variant="small" color="textSecondary">
              {record}
            </Text>
          )}
          <Text variant="small" color="textSecondary">
            {fill(texts.memberSince, { date: formatDate(memberSince, strings).short })}
          </Text>
        </View>
      </View>

      {isOwner ? <OwnerNote /> : !profile && <Text style={styles.note}>{texts.hidden}</Text>}
      {!isOwner && (session.status === "guest" || isEmployer) && (
        <View style={styles.actions}>
          {profile && <OfferButton workerId={id} />}
          {isEmployer && <WriteButton workerId={id} name={name} />}
        </View>
      )}
      {isEmployer && <OffersToWorker workerId={id} />}
      {profile && <WorkerProfile profile={profile} />}
      <WorkerLinks links={socialLinks} />
      {profile && !isOwner && (
        <Text variant="small" color="textSecondary" style={styles.note}>
          {texts.privacy}
        </Text>
      )}
      <WorkerReviews reviews={worker.reviews} count={rating.count} />
      {!isOwner && (
        <View style={styles.report}>
          <ReportButton targetType="USER" targetId={id} subject={name} />
        </View>
      )}
    </>
  );
}

/** The person looks at their own page: says when employers do not see it in the list */
function OwnerNote() {
  const { workers, offers } = useStrings();
  const router = useRouter();
  const me = useMe().data;
  if (!me) return null;
  const note = !me.workerProfile ? workers.profile.ownMissing : me.workerProfile.visible ? null : workers.profile.ownHidden;
  return (
    <View style={styles.actions}>
      {note && <Text>{note}</Text>}
      <Button variant="quiet" label={offers.openProfile} onPress={() => router.push("/work-profile")} />
    </View>
  );
}

function OfferButton({ workerId }: { workerId: string }) {
  const { workers } = useStrings();
  const router = useRouter();
  const requireLogin = useRequireLogin();
  return (
    <Button
      label={workers.offerTitle}
      onPress={() => requireLogin(() => router.push({ pathname: "/worker/[id]/offer", params: { id: workerId } }))}
    />
  );
}

/** Only people who agreed on work can write to each other, and the server's list of conversations knows who they are */
function WriteButton({ workerId, name }: { workerId: string; name: string }) {
  const canWrite = useChats().data?.some(({ partner }) => partner.id === workerId && partner.active);
  return canWrite ? <MessageButton userId={workerId} name={name} /> : null;
}

function OffersToWorker({ workerId }: { workerId: string }) {
  const { workers } = useStrings();
  const { data, error, refetch } = useWorkerOffers(workerId);
  if (data ? data.offers.length === 0 : !error) return null;
  return (
    <FormSection title={workers.profile.offers}>
      {data ? (
        data.offers.map((offer) => <SentOfferCard key={offer.id} offer={offer} onProfile />)
      ) : (
        <LoadProblem error={error} onRetry={refetch} />
      )}
    </FormSection>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.sm },
  names: { flex: 1, gap: 2 },
  note: { marginTop: spacing.lg },
  actions: { gap: spacing.sm, marginTop: spacing.lg },
  report: { alignItems: "flex-start", marginTop: spacing.lg },
});
