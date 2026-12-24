import type { UserPosition } from "@baito/contracts";

// The visitor's own position. It lives in the memory of the open page only: never in an address, a cookie, the
// browser's storage or a log. It leaves the browser in one place, the X-Position header (api.ts)

/** The same as HEADERS.position in @baito/contracts; importing that would bring its whole validation library along */
export const POSITION_HEADER = "X-Position";

const round = (degrees: number) => Math.round(degrees * 1000) / 1000;

/** About 100 m: enough to sort jobs by distance, not to tell which house someone is in */
export const roundPosition = ({ latitude, longitude }: UserPosition): UserPosition => ({ latitude: round(latitude), longitude: round(longitude) });

export const formatPosition = (position: UserPosition) => {
  const { latitude, longitude } = roundPosition(position);
  return `${latitude},${longitude}`;
};

/** refused: only the visitor can change it. notFound: the device cannot tell, or not now */
export type PositionProblem = "refused" | "notFound";

/** Asks the browser, which asks the visitor. Only call it after the page has said why. Already rounded. */
export function findPosition(): Promise<UserPosition | PositionProblem> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve("notFound");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(roundPosition(coords)),
      ({ code, PERMISSION_DENIED }) => resolve(code === PERMISSION_DENIED ? "refused" : "notFound"),
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 5 * 60_000 },
    );
  });
}
