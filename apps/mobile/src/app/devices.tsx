import type { Session } from "@baito/contracts";
import { radius, spacing } from "@baito/tokens";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { api } from "@/api";
import { ApiError, errorText } from "@/api/errors";
import { useIsOnline } from "@/api/query-client";
import { useSession } from "@/auth/session";
import { useSideTexts } from "@/auth/side-texts";
import { Button } from "@/components/button";
import { ConfirmSheet } from "@/components/confirm-sheet";
import { Icon } from "@/components/icon";
import { LoginPrompt } from "@/components/login-prompt";
import { LoadProblem } from "@/components/problem";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { fill, useStrings, type Strings } from "@/i18n";
import { formatDate } from "@/jobs/format-job";
import { useTheme } from "@/theme/theme";

export default function DevicesScreen() {
  const strings = useStrings();
  const { loginText } = useSideTexts();
  const session = useSession();
  return (
    <Screen back title={strings.devices.title}>
      {session.status === "user" ? (
        <Devices />
      ) : (
        <LoginPrompt icon="phone" text={loginText} />
      )}
    </Screen>
  );
}

const sessionsKey = ["me", "sessions"];

const deviceName = ({ deviceName: name, kind }: Session, { devices }: Strings) =>
  name ?? (kind === "WEB" ? devices.website : devices.unknownApp);

/** The server notes the use of a login about once a day, so the time of day would be misleading */
function lastUsed({ lastUsedAt }: Session, strings: Strings) {
  const date = formatDate(lastUsedAt, strings);
  const today = formatDate(new Date().toISOString(), strings);
  return fill(strings.devices.lastUsed, { date: date.short === today.short ? strings.devices.today : date.short });
}

function Devices() {
  const strings = useStrings();
  const online = useIsOnline();
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState<Session | null>(null);
  const sessions = useQuery({ queryKey: sessionsKey, queryFn: ({ signal }) => api("getSessions", { signal }) });
  const end = useMutation({
    mutationFn: async (id: string) => {
      try {
        await api("deleteSession", { params: { id } });
      } catch (error) {
        // It has ended already, which is what the user wants
        if (!(error instanceof ApiError && error.code === "NOT_FOUND")) throw error;
      }
    },
    onSuccess: () => {
      setLeaving(null);
      return queryClient.invalidateQueries({ queryKey: sessionsKey });
    },
  });

  if (!sessions.data) {
    return (
      <LoadProblem error={sessions.error} loading={online && sessions.isLoading} onRetry={sessions.refetch} />
    );
  }

  return (
    <>
      <Text color="textSecondary" style={styles.intro}>
        {strings.devices.text}
      </Text>
      {sessions.data.items.map((session) => (
        <Device
          key={session.id}
          session={session}
          onLogOut={() => {
            end.reset();
            setLeaving(session);
          }}
        />
      ))}
      <ConfirmSheet
        visible={leaving !== null}
        title={strings.devices.confirmTitle}
        text={leaving ? fill(strings.devices.confirmText, { name: deviceName(leaving, strings) }) : ""}
        confirmLabel={strings.devices.logOut}
        busy={end.isPending}
        error={end.error && errorText(end.error, strings)}
        onConfirm={() => leaving && end.mutate(leaving.id)}
        onClose={() => setLeaving(null)}
      />
    </>
  );
}

function Device({ session, onLogOut }: { session: Session; onLogOut: () => void }) {
  const strings = useStrings();
  const { colors } = useTheme();
  const name = deviceName(session, strings);
  return (
    <View style={[styles.device, { borderBottomColor: colors.borderSubtle }]}>
      <Icon name={session.kind === "WEB" ? "browser" : "phone"} size={24} />
      <View style={styles.details}>
        <Text weight="600">{name}</Text>
        <Text variant="small" color="textSecondary">
          {lastUsed(session, strings)}
        </Text>
      </View>
      {session.current ? (
        <View style={[styles.current, { backgroundColor: colors.statusAcceptedBackground }]}>
          <Text variant="small" weight="600" color="statusAcceptedText">
            {strings.devices.current}
          </Text>
        </View>
      ) : (
        <Button
          variant="link"
          label={strings.devices.logOut}
          accessibilityLabel={fill(strings.devices.logOutDevice, { name })}
          onPress={onLogOut}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: spacing.xs, marginBottom: spacing.sm },
  device: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 72,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  details: { flex: 1, gap: 2 },
  current: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.full },
});
