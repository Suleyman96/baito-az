// What screen readers are told although nothing on the page takes the focus, such as a new number of results.
// Shown nowhere; spoken by components/Announcer.tsx

let text = "";
const listeners = new Set<() => void>();

/** The same words twice in a row are spoken twice: an invisible space makes the second time a change */
export function announce(message: string) {
  text = message && message === text ? `${message}\u00a0` : message;
  listeners.forEach((listener) => listener());
}

export const getAnnouncement = () => text;

export function subscribeToAnnouncements(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
