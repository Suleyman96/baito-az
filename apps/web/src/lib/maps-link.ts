/** Link that opens the place in Google Maps: directions and street names, which the site's own map does not have. Needs no key. */
export function mapsLink(place: { address?: string | null; latitude?: number | null; longitude?: number | null }) {
  const query =
    place.latitude != null && place.longitude != null ? `${place.latitude},${place.longitude}` : (place.address ?? "");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
