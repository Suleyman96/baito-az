import { hasMap } from "@/map/available";

import type { AnyPin, JobMapProps } from "./job-map-parts";

/** The library needs its own code in the app and stops one without it, Expo Go, as soon as it is loaded */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { FreeMap } = hasMap ? (require("./free-map") as typeof import("./free-map")) : { FreeMap: () => null };

export const JobMap: <Pin extends AnyPin>(props: JobMapProps<Pin>) => React.ReactNode = FreeMap;
