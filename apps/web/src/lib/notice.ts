// A short message shown over the page (components/Notice.tsx), for a problem whose own place on the page may be gone,
// such as a job that left the list. It stays until it is closed or another page is opened: people read at different speeds

let text = "";
const listeners = new Set<() => void>();

const set = (next: string) => {
  text = next;
  listeners.forEach((listener) => listener());
};

export const showNotice = (message: string) => set(message);

export function hideNotice() {
  if (text) set("");
}

export const getNotice = () => text;

export function subscribeToNotice(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
