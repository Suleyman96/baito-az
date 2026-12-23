// A short message shown over the page (components/Notice.tsx), for a problem whose own place on the page may be gone,
// such as a job that left the list

let text = "";
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const set = (next: string) => {
  text = next;
  listeners.forEach((listener) => listener());
};

export function showNotice(message: string) {
  clearTimeout(timer);
  set(message);
  timer = setTimeout(() => set(""), 8000);
}

export function hideNotice() {
  clearTimeout(timer);
  if (text) set("");
}

export const getNotice = () => text;

export function subscribeToNotice(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
