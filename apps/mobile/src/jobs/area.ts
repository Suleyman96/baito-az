import { z } from "zod";

import { createSavedValue } from "@/storage/saved-value";

/** The district the user picked on the home screen; null for all of Azerbaijan */
export const savedArea = createSavedValue("baito.area", z.string().nullable(), null);
