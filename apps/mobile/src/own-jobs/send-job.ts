import { cleanText, squeezeSpaces, type BodyOf } from "@baito/contracts";
import { useRef, useState } from "react";

import { api } from "@/api";
import { ApiError, type ApiErrorCode } from "@/api/errors";
import type { OwnJob, OwnJobDetail } from "@/api/responses";

import { isJobChanged, keepNewMark } from "./queries";

type Body = BodyOf<"updateJob">;
/** found: an earlier request, whose answer was lost, has probably made this job already */
export type SendResult = { kind: "saved" | "found"; job: OwnJob };
export type SendJob = {
  send: (body: Body) => Promise<SendResult>;
  /** The last answer did not arrive, so nobody knows whether the job was saved */
  lost: boolean;
  /** The user wants a second one all the same */
  forgetLost: () => void;
};

/** After these the server may have done what it was asked */
const unclear: ApiErrorCode[] = ["NETWORK", "TIMEOUT", "BAD_RESPONSE", "INTERNAL"];
const isUnclear = (error: unknown) => error instanceof ApiError && unclear.includes(error.code);

const day = 24 * 60 * 60 * 1000;

/** The same job among the latest ones. Generous with the time, since the phone's clock may be wrong: the user decides */
async function findSentJob({ body, sentAt }: { body: Body; sentAt: number }): Promise<OwnJob | undefined> {
  const { items } = await api("getOwnJobs", { query: { limit: 10 } });
  return items
    .map(keepNewMark)
    .find(
      (job) =>
        job.status === "PENDING" &&
        job.title === squeezeSpaces(cleanText(body.title)) &&
        job.employmentType === body.employmentType &&
        job.category === body.category &&
        job.place.locationId === body.locationId &&
        Date.parse(job.createdAt) > sentAt - day,
    );
}

/** A second request would make a second job, so after a lost answer the employer's latest jobs are looked at first */
export function useCreateJob(): SendJob {
  const unanswered = useRef<{ body: Body; sentAt: number } | null>(null);
  const [lost, setLost] = useState(false);

  async function send({ imageIds: _none, ...body }: Body): Promise<SendResult> {
    if (unanswered.current) {
      const job = await findSentJob(unanswered.current);
      if (job) return { kind: "found", job };
    }
    const sentAt = Date.now();
    try {
      return { kind: "saved", job: await api("createJob", { body }) };
    } catch (error) {
      unanswered.current = isUnclear(error) ? { body, sentAt } : null;
      setLost(unanswered.current !== null);
      throw error;
    }
  }

  return {
    send,
    lost,
    forgetLost: () => {
      unanswered.current = null;
      setLost(false);
    },
  };
}

/**
 * Saving a change twice does no harm, but a photo can be used only once. Those that a lost request had added are the
 * job's own by now: they are named as such.
 */
async function nameSavedPhotos(job: OwnJobDetail, sentPhotos: string[], body: Body): Promise<Body> {
  const { images } = await api("getOwnJob", { params: { id: job.id } });
  const before = new Set(job.images.map(({ id }) => id));
  const added = images.map(({ id }) => id).filter((id) => !before.has(id));
  // In the order in which they were sent
  const savedAs = new Map(sentPhotos.slice(0, added.length).map((uploadId, index) => [uploadId, added[index] as string]));
  const uploadIds = body.imageUploadIds ?? [];
  return {
    ...body,
    imageIds: [...(body.imageIds ?? []), ...uploadIds.flatMap((id) => savedAs.get(id) ?? [])],
    imageUploadIds: uploadIds.filter((id) => !savedAs.has(id)),
  };
}

export function useUpdateJob(job: OwnJobDetail, onJobChanged: () => void): SendJob {
  const unansweredPhotos = useRef<string[]>([]);

  async function send(body: Body): Promise<SendResult> {
    try {
      const next = unansweredPhotos.current.length > 0 ? await nameSavedPhotos(job, unansweredPhotos.current, body) : body;
      return { kind: "saved", job: await api("updateJob", { params: { id: job.id }, body: next }) };
    } catch (error) {
      if (isUnclear(error)) unansweredPhotos.current = [...new Set([...unansweredPhotos.current, ...(body.imageUploadIds ?? [])])];
      if (isJobChanged(error)) onJobChanged();
      throw error;
    }
  }

  return { send, lost: false, forgetLost: () => undefined };
}
