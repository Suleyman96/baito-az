import { useRouter } from "expo-router";

import { Button } from "@/components/button";
import { useStrings } from "@/i18n";

type MessageButtonProps = {
  userId: string;
  /** For screen readers: there can be several of these buttons on a screen */
  name: string;
  variant?: "quiet" | "link";
};

/** Opens the conversation with someone the user works for or has hired */
export function MessageButton({ userId, name, variant = "quiet" }: MessageButtonProps) {
  const { chats } = useStrings();
  const router = useRouter();
  return (
    <Button
      variant={variant}
      label={chats.write}
      accessibilityLabel={`${chats.write}: ${name}`}
      onPress={() => router.push({ pathname: "/chats/[id]", params: { id: userId } })}
    />
  );
}
