import type { Account } from "@/auth/session";
import { Text } from "@/components/text";

/** The employer's own account */
export function EmployerProfile({ account }: { account: Account }) {
  return <Text variant="title">{account.name}</Text>;
}
