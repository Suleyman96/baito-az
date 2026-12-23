import { fail, ok } from "./result";

// Pages of a list that is sorted by time, newest first. The cursor names the last row of a page, so rows added
// or removed meanwhile neither repeat nor skip anything

export type PageQuery = { limit: number; cursor?: string };
/** Where a row is in the list; the id decides between rows of the same moment */
export type RowPosition = { createdAt: Date; id: string };

export const encodeCursor = ({ createdAt, id }: RowPosition) => Buffer.from(`${createdAt.getTime()}.${id}`).toString("base64url");

/** The row after which the page starts; null for the first page. A cursor that is not ours is invalid input */
export function readCursor({ cursor }: PageQuery) {
  if (!cursor) return ok(null);
  const [, time, id] = /^(\d{1,14})\.([\w-]{1,64})$/.exec(Buffer.from(cursor, "base64url").toString("utf8")) ?? [];
  return id ? ok<RowPosition>({ createdAt: new Date(Number(time)), id }) : fail("VALIDATION", { cursor: "invalid" });
}

/** Makes a page from up to `limit` + 1 rows: the extra one only tells that there are more */
export function toPage<Row, Item>(rows: Row[], limit: number, position: (row: Row) => RowPosition, toItem: (row: Row) => Item) {
  const page = rows.slice(0, limit);
  return { items: page.map(toItem), nextCursor: rows.length > limit ? encodeCursor(position(page[page.length - 1])) : null };
}
