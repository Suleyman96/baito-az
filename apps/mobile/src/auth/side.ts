import { z } from "zod";

import { createSavedValue } from "@/storage/saved-value";
import { useStore } from "@/storage/store";

import { getSession, useSession, type Account, type SessionState } from "./session";

/** The side of the app that someone uses: looking for work, or for workers */
export type Side = Account["role"];

/** What a visitor without an account said they look for; null until they choose */
export const visitorSide = createSavedValue<Side | null>("baito.side", z.enum(["SEEKER", "EMPLOYER"]).nullable(), null);

/** An account decides by itself. A visitor who has not chosen sees the job seekers' side, as on the website */
const sideOf = (session: SessionState, chosen: Side | null): Side => (session.status === "user" ? session.account.role : (chosen ?? "SEEKER"));

export const useSide = (): Side => sideOf(useSession(), useStore(visitorSide));
/** Outside React */
export const getSide = (): Side => sideOf(getSession(), visitorSide.get());
