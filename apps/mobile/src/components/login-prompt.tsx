import { spacing } from "@baito/tokens";
import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useSession } from "@/auth/session";
import { useStrings } from "@/i18n";

import { Button } from "./button";
import { EmptyState } from "./empty-state";
import type { IconName } from "./icon-paths";

/** In place of content that belongs to an account, for someone who is not logged in */
export function LoginPrompt({ icon, text, title }: { icon: IconName; text: string; title?: string }) {
  const { auth } = useStrings();
  const router = useRouter();
  const session = useSession();
  if (session.status !== "guest") return null;
  return (
    <>
      <EmptyState
        icon={icon}
        title={title ?? auth.needLogin}
        text={session.ended ? auth.ended : text}
        action={{ label: auth.submitLogin, onPress: () => router.push("/login") }}
      />
      <View style={styles.register}>
        <Button variant="link" label={auth.submitRegister} onPress={() => router.push("/register")} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  register: { alignItems: "center", marginTop: -spacing.xl },
});
