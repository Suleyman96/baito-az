import "server-only";
import type { HiresPage } from "@baito/contracts";
import { listGeneralAgreements, listWork, toApiAgreement } from "./hires";
import { apiImage, getListedIds } from "./job-view";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

const PAGE_NUMBER = /^[1-9]\d{0,5}$/;

/** The people an employer hired, as the API shows them. The cursor is the number of the page, as in getSeekerWork */
export async function getEmployerHires({ id, role }: Pick<Viewer, "id" | "role">, { view, cursor }: { view: "current" | "past"; cursor?: string }): Promise<Result<HiresPage>> {
  if (role !== "EMPLOYER") return failForm("FORBIDDEN", "employersOnly");
  if (cursor !== undefined && !PAGE_NUMBER.test(cursor)) return fail("VALIDATION", { cursor: "invalid" });
  const viewer = { id, role };
  const past = view === "past";
  const wanted = cursor ? Number(cursor) : 1;
  const [{ items, page, pageCount, currentCount, pastCount }, agreements] = await Promise.all([listWork(viewer, { past, page: wanted }), past ? [] : listGeneralAgreements(viewer)]);
  // Fewer pages than before: nothing is left after the last one
  const shown = page === wanted ? items : [];
  const listed = await getListedIds(shown.map((item) => item.id));
  return ok({
    items: shown.map((item) => ({
      key: item.key,
      job: { id: item.id, title: item.title, employmentType: item.employmentType, open: listed.has(item.id) },
      place: { district: item.place.district.slug, locationId: item.place.id, name: item.place.name },
      pay: { min: item.pay.salaryMin, max: item.pay.salaryMax, period: item.pay.payPeriod },
      workStart: item.workStart?.toISOString() ?? null,
      durationHours: item.durationHours,
      completed: item.completed,
      ended: item.ended,
      canComplete: item.canComplete,
      // Without an accepted application there is nobody whose work the site counts
      completeReminder: item.canComplete && item.ended && item.hires.some(({ source }) => source === "application"),
      unanswered: item.unanswered,
      hires: item.hires.flatMap(({ id: hireId, source, hiredAt, worker, canReview, reviewsFrom }) =>
        // None: deleted in this very moment
        worker
          ? [
              {
                id: hireId,
                source,
                hiredAt: hiredAt.toISOString(),
                worker: { id: worker.id, name: worker.name, avatar: worker.avatarId ? apiImage(worker.avatarId) : null, hasPage: worker.hasPage },
                phone: worker.phone,
                canReview,
                reviewsFrom: reviewsFrom?.toISOString() ?? null,
              },
            ]
          : [],
      ),
    })),
    nextCursor: page < pageCount ? String(page + 1) : null,
    currentCount,
    pastCount,
    agreements: agreements.map(toApiAgreement),
  });
}
