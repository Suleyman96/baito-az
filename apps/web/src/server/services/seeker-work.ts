import "server-only";
import type { WorkPage } from "@baito/contracts";
import { listGeneralAgreements, listWork } from "./hires";
import { apiImage, getListedIds } from "./job-view";
import { fail, failForm, ok, type Result, type Viewer } from "./result";

/** A job seeker's work as the API shows it. The cursor is the number of the page: what is past hardly changes while someone reads it */
export async function getSeekerWork({ id, role }: Pick<Viewer, "id" | "role">, { view, cursor }: { view: "current" | "past"; cursor?: string }): Promise<Result<WorkPage>> {
  if (role !== "SEEKER") return failForm("FORBIDDEN", "seekersOnly");
  if (cursor !== undefined && !/^[1-9]\d{0,5}$/.test(cursor)) return fail("VALIDATION", { cursor: "invalid" });
  const viewer = { id, role };
  const past = view === "past";
  const wanted = cursor ? Number(cursor) : 1;
  const [{ items, page, pageCount, currentCount, pastCount }, agreements] = await Promise.all([listWork(viewer, { past, page: wanted }), past ? [] : listGeneralAgreements(viewer)]);
  // Fewer pages than before: nothing is left after the last one
  const shown = page === wanted ? items : [];
  const listed = await getListedIds(shown.map((item) => item.id));
  return ok({
    items: shown.map(({ id: jobId, title, employmentType, company, place, pay, hires: [hire], ...item }) => ({
      id: hire.id,
      source: hire.source,
      hiredAt: hire.hiredAt.toISOString(),
      job: { id: jobId, title, employmentType, open: listed.has(jobId) },
      company: {
        id: company.id,
        name: company.name,
        logo: company.avatarId ? apiImage(company.avatarId) : null,
        isPrivatePerson: company.isPrivatePerson,
        ownerId: company.hasPage ? company.ownerId : null,
      },
      place: { district: place.district.slug, locationId: place.id, name: place.name },
      pay: { min: pay.salaryMin, max: pay.salaryMax, period: pay.payPeriod },
      workStart: item.workStart?.toISOString() ?? null,
      durationHours: item.durationHours,
      completed: item.completed,
      ended: item.ended,
      contact: hire.contact,
      address: hire.address,
      canReview: hire.canReview,
      reviewsFrom: hire.reviewsFrom?.toISOString() ?? null,
    })),
    nextCursor: page < pageCount ? String(page + 1) : null,
    currentCount,
    pastCount,
    agreements: agreements.map(({ id: offerId, agreedAt, personId, name, avatarId }) => ({
      id: offerId,
      agreedAt: agreedAt.toISOString(),
      personId,
      name,
      avatar: avatarId ? apiImage(avatarId) : null,
    })),
  });
}
