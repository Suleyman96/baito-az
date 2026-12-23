import "server-only";
import { blobStorage } from "./blob";
import { chooseStorage } from "./choose";
import { localStorage } from "./local";
import type { FileStorage } from "./types";

/** The storage of this server. Throws when none is set up, so nothing is ever kept in the wrong place. */
export const getStorage = (): FileStorage => (chooseStorage(process.env) === "blob" ? blobStorage : localStorage);
