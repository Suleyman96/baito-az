import { z } from "zod";
import type { FieldErrorKey } from "./errors";

/** About 100 m: precise enough to sort jobs by distance, not to tell which house someone is in */
const roundCoordinate = (value: number) => Math.round(value * 1000) / 1000;

export type UserPosition = { latitude: number; longitude: number };

/** The user's position rounded as it must be before it leaves the phone */
export const roundPosition = ({ latitude, longitude }: UserPosition): UserPosition => ({ latitude: roundCoordinate(latitude), longitude: roundCoordinate(longitude) });

/** The value of the X-Position header: "41.634,46.643", always rounded */
export function formatPosition(position: UserPosition) {
  const { latitude, longitude } = roundPosition(position);
  return `${latitude},${longitude}`;
}

/** Reads the X-Position header; rounds again in case an app did not */
export const positionHeaderSchema = z.string().transform((value, ctx) => {
  const match = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(value.trim());
  const position = match && { latitude: Number(match[1]), longitude: Number(match[2]) };
  if (!position || Math.abs(position.latitude) > 90 || Math.abs(position.longitude) > 180) {
    ctx.addIssue({ code: "custom", message: "locationInvalid" satisfies FieldErrorKey });
    return z.NEVER;
  }
  return roundPosition(position);
});
