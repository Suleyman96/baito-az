import { z } from "zod";
import { applicationSchema, applicationsPageSchema, applyBodySchema } from "./applications";
import { authSessionSchema, codeResetBodySchema, confirmPhoneBodySchema, loginBodySchema, passwordResetBodySchema, registerBodySchema } from "./auth";
import { chatMessageBodySchema, chatQuerySchema, chatSchema, chatsSchema, readChatBodySchema, sentMessageSchema } from "./chats";
import { pageQuerySchema } from "./common";
import { companiesPageSchema, companyDetailSchema } from "./companies";
import { configSchema, locationsSchema } from "./config";
import { hiresPageSchema } from "./hires";
import { jobAlertBodySchema, jobAlertSchema, jobAlertsSchema } from "./job-alerts";
import { jobDetailSchema, jobsMapQuerySchema, jobsMapSchema, jobsPageSchema, jobsQuerySchema } from "./jobs";
import { avatarBodySchema, avatarSchema, deleteMeBodySchema, meSchema, myResumeSchema, passwordBodySchema, resumeBodySchema, updateMeBodySchema, whatsappBodySchema } from "./me";
import { myCompanyBodySchema, myCompanySchema } from "./my-company";
import { notificationsPageSchema, readNotificationsBodySchema, readNotificationsSchema } from "./notifications";
import { offerReplyBodySchema, offerSchema, offersPageSchema } from "./offers";
import { createJobBodySchema, ownJobDetailSchema, ownJobQuerySchema, ownJobSchema, ownJobsPageSchema, reactivateJobBodySchema, updateJobBodySchema } from "./own-jobs";
import { answerApplicationBodySchema, receivedApplicationDetailSchema, receivedApplicationsPageSchema, receivedApplicationsQuerySchema } from "./received-applications";
import { chatReportBodySchema, reportBodySchema } from "./reports";
import { resumeQuerySchema } from "./resumes";
import { myReviewsSchema, reviewBodySchema, writtenReviewSchema } from "./reviews";
import { savedJobsPageSchema } from "./saved-jobs";
import { sendOfferBodySchema, sentOfferSchema, sentOffersPageSchema, workerOffersSchema } from "./sent-offers";
import { pushTokenBodySchema, sessionsSchema } from "./sessions";
import { uploadBodySchema, uploadSchema, uploadTicketSchema } from "./uploads";
import { workPageSchema, workQuerySchema } from "./work";
import { workerDetailSchema, workerProfileBodySchema, workersMapQuerySchema, workersMapSchema, workersPageSchema, workersQuerySchema } from "./workers";

export const API_BASE_PATH = "/api/v1";

export const HEADERS = {
  /** "Bearer <token>" */
  authorization: "Authorization",
  /** The user's position, from formatPosition(). In a header because web addresses end up in server logs */
  position: "X-Position",
  /** "1.4.0" and "ios" or "android", on every request */
  appVersion: "X-App-Version",
  appPlatform: "X-App-Platform",
} as const;

type EndpointDefinition = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Under API_BASE_PATH, with {name} for path values */
  path: string;
  /** none: a token is not read. optional: works without one, adds personal data with one. seeker, employer: only they */
  auth: "none" | "optional" | "user" | "seeker" | "employer";
  query?: z.ZodType;
  body?: z.ZodType;
  /** Status of a successful answer */
  status: 200 | 201 | 204;
  /** null: no body (204), or a file */
  response: z.ZodType | null;
};

export const endpoints = {
  getConfig: { method: "GET", path: "/config", auth: "none", status: 200, response: configSchema },
  getLocations: { method: "GET", path: "/districts/{slug}/locations", auth: "none", status: 200, response: locationsSchema },

  register: { method: "POST", path: "/auth/register", auth: "none", body: registerBodySchema, status: 201, response: authSessionSchema },
  login: { method: "POST", path: "/auth/login", auth: "none", body: loginBodySchema, status: 200, response: authSessionSchema },
  logout: { method: "POST", path: "/auth/logout", auth: "user", status: 204, response: null },
  requestPasswordReset: { method: "POST", path: "/auth/password-reset", auth: "none", body: passwordResetBodySchema, status: 204, response: null },
  resetPasswordWithCode: { method: "POST", path: "/auth/password-reset/code", auth: "none", body: codeResetBodySchema, status: 204, response: null },

  getJobs: { method: "GET", path: "/jobs", auth: "optional", query: jobsQuerySchema, status: 200, response: jobsPageSchema },
  getJobsMap: { method: "GET", path: "/jobs/map", auth: "none", query: jobsMapQuerySchema, status: 200, response: jobsMapSchema },
  getJob: { method: "GET", path: "/jobs/{id}", auth: "optional", status: 200, response: jobDetailSchema },

  getCompanies: { method: "GET", path: "/companies", auth: "none", query: pageQuerySchema, status: 200, response: companiesPageSchema },
  getCompany: { method: "GET", path: "/companies/{id}", auth: "none", status: 200, response: companyDetailSchema },
  getWorkers: { method: "GET", path: "/workers", auth: "none", query: workersQuerySchema, status: 200, response: workersPageSchema },
  getWorkersMap: { method: "GET", path: "/workers/map", auth: "none", query: workersMapQuerySchema, status: 200, response: workersMapSchema },
  getWorker: { method: "GET", path: "/workers/{id}", auth: "optional", status: 200, response: workerDetailSchema },

  getSavedJobs: { method: "GET", path: "/me/saved-jobs", auth: "user", query: pageQuerySchema, status: 200, response: savedJobsPageSchema },
  saveJob: { method: "PUT", path: "/me/saved-jobs/{jobId}", auth: "user", status: 204, response: null },
  unsaveJob: { method: "DELETE", path: "/me/saved-jobs/{jobId}", auth: "user", status: 204, response: null },

  apply: { method: "POST", path: "/jobs/{id}/applications", auth: "seeker", body: applyBodySchema, status: 201, response: applicationSchema },
  withdrawApplication: { method: "POST", path: "/me/applications/{id}/withdraw", auth: "seeker", status: 200, response: applicationSchema },
  getMyApplications: { method: "GET", path: "/me/applications", auth: "seeker", query: pageQuerySchema, status: 200, response: applicationsPageSchema },

  getMe: { method: "GET", path: "/me", auth: "user", status: 200, response: meSchema },
  updateMe: { method: "PATCH", path: "/me", auth: "user", body: updateMeBodySchema, status: 200, response: meSchema },
  deleteMe: { method: "DELETE", path: "/me", auth: "user", body: deleteMeBodySchema, status: 204, response: null },
  saveWorkerProfile: { method: "PUT", path: "/me/worker-profile", auth: "seeker", body: workerProfileBodySchema, status: 200, response: meSchema },
  setAvatar: { method: "PUT", path: "/me/avatar", auth: "user", body: avatarBodySchema, status: 200, response: avatarSchema },
  setResume: { method: "PUT", path: "/me/resume", auth: "seeker", body: resumeBodySchema, status: 200, response: myResumeSchema },
  changePassword: { method: "PUT", path: "/me/password", auth: "user", body: passwordBodySchema, status: 204, response: null },
  setWhatsapp: { method: "PUT", path: "/me/whatsapp", auth: "user", body: whatsappBodySchema, status: 200, response: meSchema },
  confirmPhone: { method: "POST", path: "/me/phone/confirm", auth: "user", body: confirmPhoneBodySchema, status: 200, response: meSchema },

  getOffers: { method: "GET", path: "/me/offers", auth: "seeker", query: pageQuerySchema, status: 200, response: offersPageSchema },
  replyToOffer: { method: "POST", path: "/me/offers/{id}/reply", auth: "seeker", body: offerReplyBodySchema, status: 200, response: offerSchema },
  cancelOffer: { method: "POST", path: "/me/offers/{id}/cancel", auth: "seeker", status: 200, response: offerSchema },

  getWork: { method: "GET", path: "/me/work", auth: "seeker", query: workQuerySchema, status: 200, response: workPageSchema },

  getOwnJobs: { method: "GET", path: "/me/jobs", auth: "employer", query: pageQuerySchema, status: 200, response: ownJobsPageSchema },
  createJob: { method: "POST", path: "/me/jobs", auth: "employer", body: createJobBodySchema, status: 201, response: ownJobSchema },
  getOwnJob: { method: "GET", path: "/me/jobs/{id}", auth: "employer", query: ownJobQuerySchema, status: 200, response: ownJobDetailSchema },
  updateJob: { method: "PUT", path: "/me/jobs/{id}", auth: "employer", body: updateJobBodySchema, status: 200, response: ownJobSchema },
  closeJob: { method: "POST", path: "/me/jobs/{id}/close", auth: "employer", status: 200, response: ownJobSchema },
  reopenJob: { method: "POST", path: "/me/jobs/{id}/reopen", auth: "employer", status: 200, response: ownJobSchema },
  reactivateJob: { method: "POST", path: "/me/jobs/{id}/reactivate", auth: "employer", body: reactivateJobBodySchema, status: 200, response: ownJobSchema },
  completeJob: { method: "POST", path: "/me/jobs/{id}/complete", auth: "employer", status: 200, response: ownJobSchema },

  getReceivedApplications: { method: "GET", path: "/me/received-applications", auth: "employer", query: receivedApplicationsQuerySchema, status: 200, response: receivedApplicationsPageSchema },
  getReceivedApplication: { method: "GET", path: "/me/received-applications/{id}", auth: "employer", status: 200, response: receivedApplicationDetailSchema },
  answerApplication: { method: "POST", path: "/me/received-applications/{id}/answer", auth: "employer", body: answerApplicationBodySchema, status: 200, response: receivedApplicationDetailSchema },

  getWorkerOffers: { method: "GET", path: "/workers/{id}/offers", auth: "employer", status: 200, response: workerOffersSchema },
  sendOffer: { method: "POST", path: "/workers/{id}/offers", auth: "employer", body: sendOfferBodySchema, status: 201, response: sentOfferSchema },
  getSentOffers: { method: "GET", path: "/me/sent-offers", auth: "employer", query: pageQuerySchema, status: 200, response: sentOffersPageSchema },
  cancelSentOffer: { method: "POST", path: "/me/sent-offers/{id}/cancel", auth: "employer", status: 200, response: sentOfferSchema },

  getHires: { method: "GET", path: "/me/hires", auth: "employer", query: workQuerySchema, status: 200, response: hiresPageSchema },

  getMyCompany: { method: "GET", path: "/me/company", auth: "employer", status: 200, response: myCompanySchema },
  updateMyCompany: { method: "PUT", path: "/me/company", auth: "employer", body: myCompanyBodySchema, status: 200, response: myCompanySchema },

  getChats: { method: "GET", path: "/me/chats", auth: "user", status: 200, response: chatsSchema },
  getChat: { method: "GET", path: "/me/chats/{userId}", auth: "user", query: chatQuerySchema, status: 200, response: chatSchema },
  sendChatMessage: { method: "POST", path: "/me/chats/{userId}/messages", auth: "user", body: chatMessageBodySchema, status: 201, response: sentMessageSchema },
  readChat: { method: "POST", path: "/me/chats/{userId}/read", auth: "user", body: readChatBodySchema, status: 204, response: null },
  reportChat: { method: "POST", path: "/me/chats/{userId}/report", auth: "user", body: chatReportBodySchema, status: 204, response: null },

  getJobAlerts: { method: "GET", path: "/me/job-alerts", auth: "seeker", status: 200, response: jobAlertsSchema },
  addJobAlert: { method: "POST", path: "/me/job-alerts", auth: "seeker", body: jobAlertBodySchema, status: 201, response: jobAlertSchema },
  deleteJobAlert: { method: "DELETE", path: "/me/job-alerts/{id}", auth: "seeker", status: 204, response: null },

  getMyReviews: { method: "GET", path: "/me/reviews", auth: "user", status: 200, response: myReviewsSchema },
  createReview: { method: "POST", path: "/reviews", auth: "user", body: reviewBodySchema, status: 201, response: writtenReviewSchema },

  getSessions: { method: "GET", path: "/me/sessions", auth: "user", status: 200, response: sessionsSchema },
  deleteSession: { method: "DELETE", path: "/me/sessions/{id}", auth: "user", status: 204, response: null },
  setPushToken: { method: "PUT", path: "/me/push-token", auth: "user", body: pushTokenBodySchema, status: 204, response: null },

  getNotifications: { method: "GET", path: "/me/notifications", auth: "user", query: pageQuerySchema, status: 200, response: notificationsPageSchema },
  readNotifications: { method: "POST", path: "/me/notifications/read", auth: "user", body: readNotificationsBodySchema, status: 200, response: readNotificationsSchema },

  createUpload: { method: "POST", path: "/uploads", auth: "user", body: uploadBodySchema, status: 201, response: uploadTicketSchema },
  completeUpload: { method: "POST", path: "/uploads/{id}/complete", auth: "user", status: 200, response: uploadSchema },
  getResumeFile: { method: "GET", path: "/resumes/{id}", auth: "user", query: resumeQuerySchema, status: 200, response: null },

  createReport: { method: "POST", path: "/reports", auth: "user", body: reportBodySchema, status: 204, response: null },
} as const satisfies Record<string, EndpointDefinition>;

export type EndpointKey = keyof typeof endpoints;
type Endpoints = typeof endpoints;

/** What the app sends as JSON; undefined for endpoints without a body */
export type BodyOf<Key extends EndpointKey> = Endpoints[Key] extends { body: infer Body extends z.ZodType } ? z.input<Body> : undefined;
/** The same after the server checked and cleaned it */
export type ParsedBodyOf<Key extends EndpointKey> = Endpoints[Key] extends { body: infer Body extends z.ZodType } ? z.output<Body> : undefined;
/** Filters as typed values, for buildPath() */
export type QueryOf<Key extends EndpointKey> = Endpoints[Key] extends { query: infer Query extends z.ZodType } ? Partial<z.output<Query>> : undefined;
/** null for 204 and files */
export type ResponseOf<Key extends EndpointKey> = Endpoints[Key]["response"] extends infer Response extends z.ZodType ? z.output<Response> : null;

type ParamNames<Path extends string> = Path extends `${string}{${infer Name}}${infer Rest}` ? Name | ParamNames<Rest> : never;
export type ParamsOf<Key extends EndpointKey> = Record<ParamNames<Endpoints[Key]["path"]>, string>;

type QueryValue = string | number | boolean | readonly (string | number)[] | null | undefined;

/** "?types=ONE_DAY%2CPART_TIME&limit=20", or "" when nothing is set. Lists are joined with commas */
export function buildQuery(query: object = {}) {
  const parts = (Object.entries(query) as [string, QueryValue][]).flatMap(([name, value]) => {
    const text = Array.isArray(value) ? value.join(",") : String(value ?? "");
    return text === "" ? [] : [`${encodeURIComponent(name)}=${encodeURIComponent(text)}`];
  });
  return parts.length ? `?${parts.join("&")}` : "";
}

/** The path of a request, to put after the site's address: buildPath("getJob", { id }) → "/api/v1/jobs/…" */
export function buildPath<Key extends EndpointKey>(key: Key, params: ParamsOf<Key>, query?: QueryOf<Key>) {
  const path = endpoints[key].path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent((params as Record<string, string>)[name] ?? ""));
  return `${API_BASE_PATH}${path}${buildQuery(query)}`;
}
