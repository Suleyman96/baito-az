import "server-only";
import { bakuDate } from "@/lib/job-expiry";
import type { PayPeriod } from "@/generated/prisma/enums";
import { apiImage } from "./job-view";

type ProfileRow = {
  district: string;
  locationId: number | null;
  location: { name: string } | null;
  availableFrom: Date | null;
  expectedPay: number | null;
  expectedPayPeriod: PayPeriod;
  portfolio: { id: string }[];
};

/**
 * The parts of a work profile that the API shows in another shape than they are stored. The rest has the same
 * names; the contract's schema drops what it does not know.
 */
export const profileShape = ({ district, locationId, location, availableFrom, expectedPay, expectedPayPeriod, portfolio }: ProfileRow) => ({
  place: { district, locationId, name: location?.name ?? null },
  availableFrom: availableFrom && bakuDate(availableFrom),
  expectedPay: { amount: expectedPay, period: expectedPayPeriod },
  portfolio: portfolio.map(({ id }) => apiImage(id)),
});
