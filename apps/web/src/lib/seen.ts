/** How long something keeps its "new" mark after the page first showed it */
const NEW_FOR = 60 * 1000;

/**
 * Whether to mark it as new. A page marks what it shows as seen and is then loaded a second time, for the badges around
 * it (RefreshOnce). "Not seen yet" alone would take the mark away in front of the reader's eyes.
 */
export const isNew = (seenAt: Date | null, now = new Date()) => !seenAt || now.getTime() - seenAt.getTime() < NEW_FOR;
