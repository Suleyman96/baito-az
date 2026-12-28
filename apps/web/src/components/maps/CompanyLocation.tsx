import { ExternalLink, MapPin } from "lucide-react";
import type { Dictionary } from "@/i18n/dictionaries";
import { mapsLink } from "@/lib/maps-link";
import { t } from "@/lib/format";
import { linkClass } from "../ui";
import { MapView } from "./MapView";

type Place = { name: string; /** null for a private person */ nameKey: string | null; address: string | null; latitude: number | null; longitude: number | null };

/**
 * Address, map pin and a Google Maps link, each only when known: many employers have no public address, and
 * the pages show the town or village on their own.
 * A private person's point is approximate: the map shows a circle and no pin, and there is no link,
 * because Google Maps would mark one exact house.
 */
export function CompanyLocation({ place, dict }: { place: Place; dict: Dictionary }) {
  const hasPoint = place.latitude !== null && place.longitude !== null;
  if (!place.address && !hasPoint) return null;
  const approximate = place.nameKey === null;

  return (
    <div className="space-y-3">
      {place.address && (
        <p className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
          <span>{place.address}</span>
        </p>
      )}
      {hasPoint && <MapView latitude={place.latitude!} longitude={place.longitude!} approximate={approximate} texts={dict.mapControls} label={t(dict.companies.mapOf, { name: place.name })} />}
      {approximate && hasPoint && !place.address && <p className="text-small text-muted">{dict.companies.approximateLocation}</p>}
      {!approximate && (
        <a href={mapsLink(place)} target="_blank" rel="noreferrer" className={linkClass}>
          {dict.companies.openInMaps}
          <ExternalLink className="size-4" aria-hidden />
        </a>
      )}
    </div>
  );
}
