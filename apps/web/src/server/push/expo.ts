// Push messages through Expo's service (https://docs.expo.dev/push-notifications/sending-notifications/), which
// passes them on to Apple and Google. Plain fetch, no SDK; no server-only import here, so it is unit-tested with a fake fetch.
import type { PushReceipt, PushSender, PushTicketResult } from "./types";

const API = "https://exp.host/--/api/v2/push";
/** A phone that was off longer than this does not get the message any more: by then it is old news */
const TTL_SECONDS = 24 * 60 * 60;
// priority "high": with Android's usual one a phone that sleeps gets the message only when someone picks it up

type Outcome = { status?: unknown; id?: unknown; details?: { error?: unknown } };
const errorOf = ({ details }: Outcome) => (typeof details?.error === "string" ? details.error : "Unknown");

/** Off without an access token: then `configured` is false and nothing is ever sent */
export function createExpoSender(options: { accessToken?: string; fetch?: typeof fetch }): PushSender {
  const accessToken = options.accessToken?.trim();
  const doFetch = options.fetch ?? fetch;

  async function post(path: "send" | "getReceipts", body: unknown): Promise<unknown> {
    if (!accessToken) throw new Error("EXPO_ACCESS_TOKEN is not set");
    const res = await doFetch(`${API}/${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const answer = (await res.json().catch(() => null)) as { data?: unknown; errors?: { code?: unknown }[] } | null;
    // Only the code: Expo's text can repeat the tokens
    if (!res.ok || !answer?.data) throw new Error(`Expo ${path} ${res.status}: ${String(answer?.errors?.[0]?.code ?? "no data")}`);
    return answer.data;
  }

  return {
    configured: !!accessToken,
    async send(messages) {
      const tickets = await post("send", messages.map((message) => ({ ...message, sound: "default", priority: "high", ttl: TTL_SECONDS })));
      if (!Array.isArray(tickets) || tickets.length !== messages.length) throw new Error("Expo send: unexpected answer");
      return tickets.map((ticket: Outcome): PushTicketResult => (ticket.status === "ok" && typeof ticket.id === "string" ? { id: ticket.id } : { error: errorOf(ticket) }));
    },
    async receipts(ids) {
      const receipts = (await post("getReceipts", { ids })) as Record<string, Outcome>;
      return new Map(Object.entries(receipts).map(([id, receipt]): [string, PushReceipt] => [id, { error: receipt.status === "ok" ? null : errorOf(receipt) }]));
    },
  };
}
