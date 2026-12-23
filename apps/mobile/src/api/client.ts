import {
  buildPath,
  endpoints,
  formatPosition,
  HEADERS,
  type BodyOf,
  type EndpointKey,
  type ParamsOf,
  type QueryOf,
  type UserPosition,
} from "@baito/contracts";

import { appPlatform, appVersion } from "./config";
import { ApiError, readErrorResponse } from "./errors";
import { responseSchema, type AnswerOf } from "./responses";

type ClientOptions = {
  baseUrl: string;
  /** The saved token, or null for a guest */
  getToken: () => Promise<string | null>;
  getLanguage: () => string;
  /** The server no longer accepts this token */
  onSessionEnded: (token: string) => Promise<void>;
  /** The server no longer accepts this version of the app */
  onUpdateRequired: () => void;
  timeoutMs?: number;
};

type Optional<Name extends string, Value> = undefined extends Value ? { [key in Name]?: undefined } : { [key in Name]: Value };

export type RequestOptions<Key extends EndpointKey> = {
  query?: QueryOf<Key>;
  signal?: AbortSignal;
  /** Used instead of the saved token */
  token?: string;
  /** For distances (getJobs, getJob). Rounded and sent only as a header, never in the address, which servers log */
  position?: UserPosition | null;
} & (keyof ParamsOf<Key> extends never ? { params?: undefined } : { params: ParamsOf<Key> }) &
  Optional<"body", BodyOf<Key>>;

type RequestArguments<Key extends EndpointKey> =
  object extends RequestOptions<Key> ? [options?: RequestOptions<Key>] : [options: RequestOptions<Key>];

export type ApiRequest = <Key extends EndpointKey>(key: Key, ...args: RequestArguments<Key>) => Promise<AnswerOf<Key>>;

const defaultTimeoutMs = 15_000;

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Sends requests as the contract describes them and checks the answers. Every failure is an ApiError */
export function createApiClient({
  baseUrl,
  getToken,
  getLanguage,
  onSessionEnded,
  onUpdateRequired,
  timeoutMs = defaultTimeoutMs,
}: ClientOptions): ApiRequest {
  /** fetch() with a time limit that covers the whole answer */
  async function send(url: string, init: RequestInit, signal?: AbortSignal) {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    const cancel = () => controller.abort();
    signal?.addEventListener("abort", cancel);
    if (signal?.aborted) cancel();

    try {
      const response = await fetch(url, { ...init, signal: controller.signal });
      return { response, body: parseJson(await response.text()) };
    } catch (error) {
      // The caller stopped it itself, so to them it is not a problem to report
      if (signal?.aborted) throw error;
      throw new ApiError(timedOut ? "TIMEOUT" : "NETWORK");
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", cancel);
    }
  }

  return async function request(key, ...[options]) {
    const { params, query, body, signal, token: givenToken, position } = (options ?? {}) as {
      params?: Record<string, string>;
      query?: object;
      body?: unknown;
      signal?: AbortSignal;
      token?: string;
      position?: UserPosition | null;
    };
    const endpoint = endpoints[key];

    function check(data: unknown) {
      const schema = responseSchema(key);
      if (!schema) return null;
      const parsed = schema.safeParse(data);
      if (!parsed.success) throw new ApiError("BAD_RESPONSE");
      return parsed.data;
    }

    async function attempt(token: string | null): Promise<unknown> {
      const { response, body: answer } = await send(
        baseUrl + buildPath(key, (params ?? {}) as ParamsOf<typeof key>, query as QueryOf<typeof key>),
        {
          method: endpoint.method,
          headers: {
            Accept: "application/json",
            "Accept-Language": getLanguage(),
            [HEADERS.appVersion]: appVersion,
            [HEADERS.appPlatform]: appPlatform,
            ...(body === undefined ? {} : { "Content-Type": "application/json" }),
            ...(position ? { [HEADERS.position]: formatPosition(position) } : {}),
            ...(token ? { [HEADERS.authorization]: `Bearer ${token}` } : {}),
          },
          body: body === undefined ? undefined : JSON.stringify(body),
          credentials: "omit",
        },
        signal,
      );
      if (response.ok) return check(answer);

      const error = readErrorResponse(response.status, answer, response.headers.get("Retry-After"));
      if (error.code === "UPDATE_REQUIRED") onUpdateRequired();
      if (error.code === "UNAUTHENTICATED" && token) {
        await onSessionEnded(token);
        // Pages that are open to everyone stay open when the login has ended
        if (endpoint.auth === "optional") return attempt(null);
      }
      throw error;
    }

    return (await attempt(endpoint.auth === "none" ? null : (givenToken ?? (await getToken())))) as never;
  };
}
