// Realistic answers of every endpoint, for building the app before the server exists. They describe one
// evening, 24 December 2026, seen by the job seeker Əli Məmmədov near Zaqatala, and agree with each other. What only
// employers get is seen by Leyla Quliyeva of "Dağ Restoranı", who wrote to him.
// For development and tests only: import from "@baito/contracts/examples", never in a released screen.
import type { AcceptedWork } from "../applications";
import type { EndpointKey, ResponseOf } from "../endpoints";
import type { ErrorCode, ErrorResponse } from "../errors";
import type { JobSummary } from "../common";
import type { ContactMethod } from "../enums";
import type { JobCard, JobContact, JobDetail } from "../jobs";
import type { Me } from "../me";
import type { WorkItem } from "../work";
import type { OwnJob, OwnJobDetail } from "../own-jobs";
import type { ReceivedApplicationDetail } from "../received-applications";
import type { SentOffer } from "../sent-offers";
import type { OwnWorkerProfile } from "../workers";

const SITE = "https://baito.work";
const image = (id: string) => ({ id, url: `${SITE}/api/images/${id}` });

const market = { id: "cmcompany0bereket0001", name: "Bərəkət Market", logo: image("cmimage000market00001"), isPrivatePerson: false };
const restaurant = { id: "cmcompany00000dag0002", name: "Dağ Restoranı", logo: image("cmimage00restoran0002"), isPrivatePerson: false };
const farmer = { id: "cmcompany000kamran003", name: "Kamran Əliyev", logo: null, isPrivatePerson: true };

const marketOwner = { id: "cmuser00000resad00001", name: "Rəşad Həsənov", role: "EMPLOYER" as const, avatar: market.logo, company: { id: market.id, name: market.name } };
const restaurantOwner = { id: "cmuser00000leyla00002", name: "Leyla Quliyeva", role: "EMPLOYER" as const, avatar: restaurant.logo, company: { id: restaurant.id, name: restaurant.name } };
const seeker = { id: "cmuser0000000eli00010", name: "Əli Məmmədov", role: "SEEKER" as const, avatar: image("cmimage0000000eli0010"), company: null };

const salesJob: JobCard = {
  id: "cmjob000000satis00001",
  title: "Satış məsləhətçisi",
  employmentType: "FULL_TIME",
  category: "sales",
  company: market,
  place: { district: "zaqatala", locationId: 4101, name: "Zaqatala şəhəri" },
  position: { latitude: 41.6296, longitude: 46.6433, approximate: false },
  distanceMeters: 640,
  pay: { min: 450, max: 600, period: "MONTH" },
  workStart: null,
  durationHours: null,
  workersNeeded: null,
  image: image("cmimage0000satis00101"),
  createdAt: "2026-12-23T06:12:00.000Z",
  lastDay: "2027-01-23",
  saved: true,
};

/** A one-day job of a private person: the position is approximate */
const yardJob: JobCard = {
  id: "cmjob000000heyet00002",
  title: "Həyət təmizliyi və odun daşınması",
  employmentType: "ONE_DAY",
  category: "other",
  company: farmer,
  place: { district: "zaqatala", locationId: 4117, name: "Car" },
  position: { latitude: 41.65, longitude: 46.66, approximate: true },
  distanceMeters: 2600,
  pay: { min: 40, max: null, period: "JOB" },
  workStart: "2026-12-26T05:00:00.000Z",
  durationHours: 5,
  workersNeeded: 2,
  image: null,
  createdAt: "2026-12-24T09:40:00.000Z",
  lastDay: "2026-12-29",
  saved: false,
};

const waiterJob: JobCard = {
  id: "cmjob00000ofisiant003",
  title: "Ofisiant",
  employmentType: "PART_TIME",
  category: "service",
  company: restaurant,
  place: { district: "sheki", locationId: 3802, name: "Şəki şəhəri" },
  position: { latitude: 41.2048, longitude: 47.1709, approximate: false },
  distanceMeters: 64800,
  pay: { min: 3.5, max: null, period: "HOUR" },
  workStart: null,
  durationHours: null,
  workersNeeded: null,
  image: null,
  createdAt: "2026-12-20T14:05:00.000Z",
  lastDay: "2027-01-20",
  saved: false,
};

/** Pay by agreement, and a village without a known position */
const orchardJob: JobCard = {
  id: "cmjob000000findiq0004",
  title: "Fındıq bağında budama işi",
  employmentType: "PART_TIME",
  category: "agriculture",
  company: restaurant,
  place: { district: "qax", locationId: 2905, name: "İlisu" },
  position: null,
  distanceMeters: null,
  pay: { min: null, max: null, period: "DAY" },
  workStart: null,
  durationHours: null,
  workersNeeded: null,
  image: null,
  createdAt: "2026-12-18T07:30:00.000Z",
  lastDay: "2027-01-18",
  saved: false,
};

/** `contact` of a job, one per choice of the employer */
export const jobContactExamples = {
  PHONE: { method: "PHONE", phone: "+994500000001" },
  WHATSAPP: { method: "WHATSAPP", phone: "+994500000001", url: "https://wa.me/994500000001" },
  SITE_ONLY: { method: "SITE_ONLY", phone: null },
} satisfies { [Method in ContactMethod]: Extract<JobContact, { method: Method }> };

const salesJobDetail: JobDetail = {
  ...salesJob,
  description: "Mağazada müştərilərə xidmət və kassa ilə iş. İş vaxtı 09:00–18:00, bazar günü istirahət.\nTəcrübə tələb olunmur, təlim veriləcək.",
  requirements: "Azərbaycan dilini sərbəst bilmək\nNəzakətli ünsiyyət",
  images: [image("cmimage0000satis00101"), image("cmimage0000satis00102")],
  contact: jobContactExamples.PHONE,
  address: "Heydər Əliyev prospekti 42, Zaqatala",
  resumeRequired: true,
  myApplication: { id: "cmapplication00000001", status: "REVIEWED", createdAt: "2026-12-23T15:20:00.000Z" },
};

const summary = (job: JobCard, change: Partial<Pick<JobSummary, "status" | "open">> = {}): JobSummary => ({
  id: job.id,
  title: job.title,
  employmentType: job.employmentType,
  status: "ACTIVE",
  open: true,
  company: job.company,
  ...change,
});

/** A finished job: closed for new applications, open for reviews */
const harvestJob = summary({ ...yardJob, id: "cmjob000000xurma00005", title: "Xurma yığımı", company: restaurant }, { status: "COMPLETED", open: false });

const resume = {
  id: "cmresume0000000eli001",
  fileName: "Əli_Məmmədov_CV.pdf",
  mimeType: "application/pdf" as const,
  size: 248_310,
  createdAt: "2026-12-10T11:00:00.000Z",
};

const publicProfile = {
  primaryProfession: "waiter",
  additionalProfessions: ["cook_assistant", "laborer"],
  skills: ["first_aid"],
  ageRange: "18-24" as const,
  experienceYears: 2,
  bio: "Məsuliyyətli və çalışqanam. Axşam növbələrində işləyə bilərəm.",
  place: { district: "zaqatala", locationId: 4101, name: "Zaqatala şəhəri" },
  workTypes: ["PART_TIME" as const, "ONE_DAY" as const],
  availableFrom: "2027-01-05",
  availableDays: ["FRI" as const, "SAT" as const, "SUN" as const],
  expectedPay: { amount: 3.5, period: "HOUR" as const },
};
const profileDetail = {
  ...publicProfile,
  workHistory: "2024–2026: «Dağ Restoranı», ofisiant",
  certificates: null,
  preferredDistricts: ["zaqatala", "balaken"],
  maxCommuteKm: 15,
  willingToRelocate: false,
  workplace: "ONSITE" as const,
  portfolio: [],
};
const workerProfile: OwnWorkerProfile = { ...profileDetail, visible: true, updatedAt: "2026-12-12T08:15:00.000Z" };

const me: Me = {
  id: seeker.id,
  role: "SEEKER",
  name: seeker.name,
  email: "ali@example.com",
  phone: "+994501110001",
  whatsappPhone: null,
  codeNumber: { number: "+994501110001", confirmed: false },
  avatar: seeker.avatar,
  socialLinks: { instagram: "ali.mammadov", facebook: null, tiktok: null, whatsapp: "994501110001", telegram: null },
  resume,
  workerProfile,
  unreadNotifications: 2,
  unseenOffers: 1,
  unreadChats: 1,
  company: null,
  newApplications: 0,
  newJobDecisions: 0,
  createdAt: "2026-10-02T10:00:00.000Z",
};

const authSession = { token: "example-token-0000000000000000000000000000000", expiresAt: "2027-03-24T15:00:00.000Z", user: me };

const reviewOfSeeker = {
  id: "cmreview0000000000001",
  rating: 5,
  comment: "Vaxtında gəldi, işini səliqə ilə gördü. Tövsiyə edirəm.",
  createdAt: "2026-11-16T12:00:00.000Z",
  jobTitle: "Toy üçün ofisiant",
  author: restaurantOwner,
};
const reviewOfRestaurant = {
  id: "cmreview0000000000002",
  rating: 4,
  comment: "Ödəniş vaxtında edildi, komanda mehriban idi.",
  createdAt: "2026-11-17T09:30:00.000Z",
  jobTitle: "Toy üçün ofisiant",
};

const workOf = ({ workStart, durationHours, place }: JobCard, contact: JobContact): AcceptedWork => ({ workStart, durationHours, place, contact, employerId: "cmuser0000kamran00003" });

const application = {
  id: "cmapplication00000001",
  status: "REVIEWED" as const,
  message: "Salam! İki il xidmət sahəsində işləmişəm, dərhal başlaya bilərəm.",
  resume: { id: resume.id, fileName: resume.fileName },
  job: summary(salesJob),
  address: null,
  work: null,
  createdAt: "2026-12-23T15:20:00.000Z",
  updatedAt: "2026-12-24T08:00:00.000Z",
};

const offer = {
  id: "cmoffer00000000000001",
  message: "Salam, Əli! Həftəsonu növbələri üçün ofisiant axtarırıq. Maraqlıdırsa, cavab yazın.",
  status: "PENDING" as const,
  reply: null,
  respondedAt: null,
  isNew: true,
  employer: { id: restaurantOwner.id, name: restaurantOwner.name, avatar: restaurantOwner.avatar, company: restaurantOwner.company },
  job: summary(waiterJob),
  canCancel: false,
  createdAt: "2026-12-24T13:10:00.000Z",
};
const acceptedOffer = { ...offer, status: "ACCEPTED" as const, reply: "Salam! Bəli, şənbə günü gələ bilərəm.", respondedAt: "2026-12-24T15:10:00.000Z", isNew: false, canCancel: true };

const farmerChat = { id: "cmuser0000kamran00003", name: farmer.name, avatar: farmer.logo, active: true };
const lastMessage = { seq: 3, mine: false, text: "Yox, hamısı var. Sağ olun!", createdAt: "2026-12-24T14:06:00.000Z", clientKey: null };
const chatMessages = [
  { seq: 1, mine: false, text: "Salam, Əli! Səhər saat 9-da gələ bilərsiniz?", createdAt: "2026-12-24T14:02:00.000Z", clientKey: null },
  { seq: 2, mine: true, text: "Salam! Bəli, gələrəm. Alət gətirim?", createdAt: "2026-12-24T14:05:00.000Z", clientKey: "example-key-0002" },
  lastMessage,
];

const workItem: WorkItem = {
  id: "cmapplication00000004",
  source: "application",
  hiredAt: "2026-11-30T12:10:00.000Z",
  job: { id: "cmjob00000000odun0007", title: "Odun doğranması", employmentType: "ONE_DAY", open: false },
  company: { ...farmer, ownerId: farmerChat.id },
  place: yardJob.place,
  pay: yardJob.pay,
  workStart: yardJob.workStart,
  durationHours: yardJob.durationHours,
  completed: false,
  ended: false,
  contact: jobContactExamples.PHONE,
  address: "Nizami küçəsi 5, Car",
  canReview: false,
  reviewsFrom: "2026-12-26T10:00:00.000Z",
};
const jobAlert = { id: "cmalert00000000000001", district: "zaqatala", category: "service" };

const workerCard = { id: seeker.id, name: seeker.name, avatar: seeker.avatar, rating: { average: 5, count: 1 }, completedJobs: 2, ...publicProfile };

// ---- What the employer sees

const nothingToDo = { edit: false, close: false, reopen: false, reactivate: false, complete: false, review: false };
const ownWaiterJob: OwnJob = {
  id: waiterJob.id,
  title: waiterJob.title,
  employmentType: waiterJob.employmentType,
  category: waiterJob.category,
  place: waiterJob.place,
  pay: waiterJob.pay,
  workStart: null,
  durationHours: null,
  workersNeeded: null,
  image: null,
  createdAt: waiterJob.createdAt,
  status: "ACTIVE",
  rejectReason: null,
  lastDay: waiterJob.lastDay,
  archivedOn: null,
  newDecision: false,
  applications: { total: 2, new: 1, unanswered: 1 },
  can: { ...nothingToDo, edit: true, close: true, complete: true },
};
const weddingJob: OwnJob = {
  ...ownWaiterJob,
  id: "cmjob00000000toy00008",
  title: "Toy üçün ofisiant",
  employmentType: "ONE_DAY",
  pay: { min: 60, max: null, period: "JOB" },
  workStart: "2026-12-27T10:00:00.000Z",
  durationHours: 8,
  workersNeeded: 4,
  createdAt: "2026-12-24T12:00:00.000Z",
  status: "PENDING",
  lastDay: null,
  applications: { total: 0, new: 0, unanswered: 0 },
  can: { ...nothingToDo, edit: true },
};
const ownWaiterJobDetail: OwnJobDetail = {
  ...ownWaiterJob,
  images: [],
  form: {
    employmentType: "PART_TIME",
    title: waiterJob.title,
    description: "Axşam növbəsində zala xidmət. Həftədə üç gün, saat 18:00-dan.",
    requirements: null,
    category: "service",
    district: "sheki",
    locationId: 3802,
    workplace: { kind: "COMPANY" },
    contactMethod: "PHONE",
    contactPhone: "+994500000002",
    payMin: 3.5,
    payMax: null,
    payPeriod: "HOUR",
    workDate: null,
    startTime: null,
    durationHours: null,
    workersNeeded: null,
  },
};

const receivedApplication = {
  id: "cmapplication00000005",
  status: "NEW" as const,
  isNew: true,
  hasResume: true,
  applicant: { id: seeker.id, name: seeker.name, avatar: seeker.avatar },
  job: { id: waiterJob.id, title: waiterJob.title },
  createdAt: "2026-12-24T11:30:00.000Z",
};
const receivedApplicationDetail: ReceivedApplicationDetail = {
  ...receivedApplication,
  applicant: { ...receivedApplication.applicant, memberSince: me.createdAt, rating: { average: 5, count: 1 }, phone: me.phone, email: me.email, hasPage: true },
  message: "Salam! Axşamlar işləyə bilərəm.",
  resume: { id: resume.id, fileName: resume.fileName, mimeType: resume.mimeType, size: resume.size },
  canAccept: true,
  canReject: true,
  updatedAt: receivedApplication.createdAt,
};

const offeredWorker = { id: seeker.id, name: seeker.name, avatar: seeker.avatar, hasPage: true };
const sentOffer: SentOffer = {
  id: offer.id,
  message: offer.message,
  status: "PENDING",
  reply: null,
  respondedAt: null,
  isNew: false,
  worker: offeredWorker,
  job: summary(waiterJob),
  canCancel: false,
  createdAt: offer.createdAt,
};
const answeredOffer: SentOffer = { ...sentOffer, id: "cmoffer00000000000004", status: "ACCEPTED", reply: "Salam! Razıyam.", respondedAt: "2026-12-22T09:00:00.000Z", isNew: true, job: null, canCancel: true, createdAt: "2026-12-21T18:00:00.000Z" };

const myCompany = {
  ...restaurant,
  companyName: restaurant.name,
  description: "Şəkidə milli mətbəx restoranı.",
  phone: "+994500000002",
  address: "M. F. Axundzadə prospekti 18, Şəki",
  position: { latitude: 41.2048, longitude: 47.1709 },
};

/** The successful answer of every endpoint; null where there is no JSON body */
export const examples = {
  getConfig: {
    minAppVersion: { ios: "1.0.0", android: "1.0.0" },
    categories: [
      { slug: "sales", jobCount: 14 },
      { slug: "service", jobCount: 11 },
      { slug: "agriculture", jobCount: 9 },
      { slug: "construction", jobCount: 7 },
      { slug: "education", jobCount: 3 },
      { slug: "healthcare", jobCount: 2 },
      { slug: "transport", jobCount: 5 },
      { slug: "it", jobCount: 1 },
      { slug: "office", jobCount: 4 },
      { slug: "other", jobCount: 8 },
    ],
    // The real answer has every city and district, and every group of professions and skills
    districts: [
      { slug: "baki", name: "Bakı", center: { latitude: 40.4093, longitude: 49.8671 } },
      { slug: "balaken", name: "Balakən", center: { latitude: 41.7263, longitude: 46.4048 } },
      { slug: "qax", name: "Qax", center: { latitude: 41.4182, longitude: 46.9204 } },
      { slug: "sheki", name: "Şəki", center: { latitude: 41.1919, longitude: 47.1706 } },
      { slug: "zaqatala", name: "Zaqatala", center: { latitude: 41.6316, longitude: 46.6448 } },
    ],
    professionGroups: [
      {
        slug: "hospitality",
        name: { az: "Restoran və qonaqlama", en: "Hospitality and food", ja: "飲食・宿泊", ru: "Общепит и гостиницы" },
        items: [
          { slug: "waiter", name: { az: "Ofisiant", en: "Waiter", ja: "ウェイター", ru: "Официант" } },
          { slug: "cook_assistant", name: { az: "Aşpaz köməkçisi", en: "Kitchen assistant", ja: "調理補助", ru: "Помощник повара" } },
        ],
      },
      {
        slug: "construction",
        name: { az: "Tikinti və təmir", en: "Construction and repair", ja: "建設・修理", ru: "Строительство и ремонт" },
        items: [{ slug: "laborer", name: { az: "Fəhlə", en: "General laborer", ja: "作業員", ru: "Разнорабочий" } }],
      },
    ],
    skillGroups: [
      {
        slug: "care_skills",
        name: { az: "Qulluq", en: "Care", ja: "ケア", ru: "Уход" },
        items: [{ slug: "first_aid", name: { az: "İlk yardım", en: "First aid", ja: "応急手当", ru: "Первая помощь" } }],
      },
    ],
    whatsapp: {
      number: "+994500000000",
      messages: {
        az: "Baito hesabım üçün kod istəyirəm",
        en: "I would like a code for my Baito account",
        ja: "Baitoアカウントのコードをください",
        ru: "Мне нужен код для аккаунта Baito",
      },
      codeMinutes: 10,
    },
  },
  getLocations: {
    items: [
      { id: 4101, name: "Zaqatala şəhəri", center: { latitude: 41.6316, longitude: 46.6448 } },
      { id: 4102, name: "Əliabad qəsəbəsi", center: { latitude: 41.4786, longitude: 46.6217 } },
      { id: 4117, name: "Car", center: null },
    ],
  },

  register: { ...authSession, user: { ...me, avatar: null, resume: null, workerProfile: null, unreadNotifications: 0, unseenOffers: 0, createdAt: "2026-12-24T15:00:00.000Z" } },
  login: authSession,
  logout: null,
  requestPasswordReset: null,
  resetPasswordWithCode: null,

  getJobs: { items: [salesJob, yardJob, waiterJob, orchardJob], nextCursor: "eyJjIjoiMjAyNi0xMi0xOCJ9" },
  getJobsMap: {
    items: [salesJob, yardJob].flatMap(({ id, title, employmentType, category, company, place, position, pay }) =>
      position ? [{ id, title, employmentType, category, company, place, position, pay }] : [],
    ),
    truncated: false,
  },
  getJob: salesJobDetail,

  getCompanies: {
    items: [
      { ...market, description: "Zaqatalada ailə marketlər şəbəkəsi.", jobCount: 5, districts: ["balaken", "zaqatala"], rating: { average: 4.7, count: 6 } },
      { ...restaurant, description: "Şəkidə milli mətbəx restoranı.", jobCount: 3, districts: ["qax", "sheki"], rating: { average: 4, count: 1 } },
      { ...farmer, description: null, jobCount: 1, districts: ["zaqatala"], rating: { average: null, count: 0 } },
    ],
    nextCursor: null,
  },
  getCompany: {
    ...restaurant,
    description: "Şəkidə milli mətbəx restoranı.",
    jobCount: 3,
    districts: ["qax", "sheki"],
    rating: { average: 4, count: 1 },
    ownerId: restaurantOwner.id,
    phone: "+994500000002",
    address: "M. F. Axundzadə prospekti 18, Şəki",
    position: { latitude: 41.2048, longitude: 47.1709, approximate: false },
    socialLinks: [{ kind: "instagram", url: "https://www.instagram.com/dag.restorani/", label: "@dag.restorani" }],
    reviews: [{ ...reviewOfRestaurant, author: seeker }],
  },
  getWorkers: { items: [workerCard], nextCursor: null },
  getWorkersMap: {
    items: [{ id: seeker.id, profession: publicProfile.primaryProfession, place: publicProfile.place, position: { latitude: 41.6316, longitude: 46.6448, approximate: true } }],
    truncated: false,
  },
  getWorker: {
    id: seeker.id,
    name: seeker.name,
    avatar: seeker.avatar,
    rating: workerCard.rating,
    completedJobs: workerCard.completedJobs,
    memberSince: me.createdAt,
    profile: profileDetail,
    socialLinks: [
      { kind: "instagram", url: "https://www.instagram.com/ali.mammadov/", label: "@ali.mammadov" },
      { kind: "whatsapp", url: "https://wa.me/994501110001", label: "+994501110001" },
    ],
    reviews: [reviewOfSeeker],
  },

  getSavedJobs: {
    items: [
      { savedAt: "2026-12-23T18:00:00.000Z", open: true, job: salesJob },
      { savedAt: "2026-11-20T18:00:00.000Z", open: false, job: { ...waiterJob, id: "cmjob00000kohne000006", title: "Qabyuyan", createdAt: "2026-11-15T09:00:00.000Z", lastDay: "2026-12-15", saved: true } },
    ],
    nextCursor: null,
  },
  saveJob: null,
  unsaveJob: null,

  apply: { ...application, id: "cmapplication00000003", status: "NEW", message: null, resume: { id: resume.id, fileName: resume.fileName }, job: summary(yardJob), createdAt: "2026-12-24T15:05:00.000Z", updatedAt: "2026-12-24T15:05:00.000Z" },
  // The CV and, for a private person's job, the address are gone
  withdrawApplication: { ...application, status: "WITHDRAWN", resume: null, updatedAt: "2026-12-24T15:20:00.000Z" },
  getMyApplications: {
    items: [
      application,
      { ...application, id: "cmapplication00000002", status: "ACCEPTED", message: null, resume: null, job: harvestJob, createdAt: "2026-12-01T10:00:00.000Z", updatedAt: "2026-12-02T07:45:00.000Z" },
      // Accepted by a private person, who found their worker and closed the job: now the address is shown
      {
        ...application,
        id: "cmapplication00000004",
        status: "ACCEPTED",
        message: null,
        resume: null,
        job: summary({ ...yardJob, id: "cmjob00000000odun0007", title: "Odun doğranması" }, { status: "CLOSED", open: false }),
        address: "Nizami küçəsi 5, Car",
        work: workOf(yardJob, jobContactExamples.PHONE),
        createdAt: "2026-11-30T09:00:00.000Z",
        updatedAt: "2026-11-30T12:10:00.000Z",
      },
    ],
    nextCursor: null,
  },

  getMe: me,
  updateMe: me,
  setWhatsapp: { ...me, whatsappPhone: "+905321234567", codeNumber: { number: "+905321234567", confirmed: false } },
  confirmPhone: { ...me, codeNumber: { number: "+994501110001", confirmed: true } },
  deleteMe: null,
  saveWorkerProfile: me,
  setAvatar: { avatar: me.avatar },
  setResume: { resume },
  changePassword: null,

  getOffers: {
    items: [
      offer,
      {
        ...offer,
        id: "cmoffer00000000000002",
        message: "Salam! Yanvar ayında anbar işi üçün köməkçi lazımdır.",
        status: "DECLINED",
        reply: "Təşəkkür edirəm, hazırda uyğun deyil.",
        respondedAt: "2026-12-15T16:20:00.000Z",
        isNew: false,
        employer: { id: marketOwner.id, name: marketOwner.name, avatar: marketOwner.avatar, company: marketOwner.company },
        job: null,
        createdAt: "2026-12-15T09:00:00.000Z",
      },
    ],
    nextCursor: null,
  },
  replyToOffer: acceptedOffer,
  cancelOffer: { ...acceptedOffer, status: "CANCELLED", canCancel: false },

  // The same page has the past work with `view=past`
  getWork: {
    items: [workItem],
    nextCursor: null,
    currentCount: 1,
    pastCount: 1,
    agreements: [{ id: "cmoffer00000000000003", agreedAt: "2026-12-20T09:00:00.000Z", personId: marketOwner.id, name: market.name, avatar: marketOwner.avatar }],
  },

  getOwnJobs: { items: [weddingJob, ownWaiterJob], nextCursor: null },
  createJob: weddingJob,
  getOwnJob: ownWaiterJobDetail,
  // Another pay only: the job stays on the site
  updateJob: { ...ownWaiterJob, pay: { min: 4, max: null, period: "HOUR" } },
  closeJob: { ...ownWaiterJob, status: "CLOSED", lastDay: null, can: { ...nothingToDo, edit: true, reopen: true, complete: true } },
  reopenJob: { ...ownWaiterJob, status: "PENDING", lastDay: null, can: { ...nothingToDo, edit: true } },
  reactivateJob: { ...ownWaiterJob, lastDay: "2027-01-23" },
  completeJob: { ...ownWaiterJob, status: "COMPLETED", lastDay: null, can: { ...nothingToDo, review: true } },

  getReceivedApplications: { items: [receivedApplication], nextCursor: null, newCount: 1 },
  getReceivedApplication: receivedApplicationDetail,
  answerApplication: { ...receivedApplicationDetail, status: "ACCEPTED", isNew: false, canAccept: false, updatedAt: "2026-12-24T15:10:00.000Z" },

  getWorkerOffers: { available: true, jobs: [{ id: waiterJob.id, title: waiterJob.title, waiting: true }], generalWaiting: false, offers: [sentOffer, answeredOffer] },
  sendOffer: sentOffer,
  getSentOffers: { items: [sentOffer, answeredOffer], nextCursor: null },
  cancelSentOffer: { ...answeredOffer, status: "CANCELLED", isNew: false, canCancel: false },

  getHires: {
    items: [
      {
        key: `${waiterJob.id}:true`,
        job: { id: waiterJob.id, title: waiterJob.title, employmentType: "PART_TIME", open: true },
        place: waiterJob.place,
        pay: waiterJob.pay,
        workStart: null,
        durationHours: null,
        completed: false,
        ended: false,
        canComplete: true,
        completeReminder: false,
        unanswered: true,
        hires: [
          {
            id: "cmapplication00000006",
            source: "application",
            hiredAt: "2026-12-22T16:00:00.000Z",
            worker: { id: "cmuser000000aysel0011", name: "Aysel Kərimova", avatar: null, hasPage: true },
            phone: "+994500000003",
            canReview: false,
            reviewsFrom: "2026-12-29T16:00:00.000Z",
          },
        ],
      },
    ],
    nextCursor: null,
    currentCount: 1,
    pastCount: 1,
    agreements: [{ id: answeredOffer.id, agreedAt: "2026-12-22T09:00:00.000Z", personId: seeker.id, name: seeker.name, avatar: seeker.avatar }],
  },

  getMyCompany: myCompany,
  updateMyCompany: myCompany,

  getChats: {
    items: [
      { partner: farmerChat, jobTitle: workItem.job.title, unread: 1, last: lastMessage },
      { partner: { id: marketOwner.id, name: market.name, avatar: marketOwner.avatar, active: true }, jobTitle: null, unread: 0, last: null },
    ],
  },
  getChat: { partner: farmerChat, jobTitle: workItem.job.title, messages: chatMessages, lastSeq: 3 },
  sendChatMessage: { seq: 4 },
  readChat: null,
  reportChat: null,

  getJobAlerts: { items: [jobAlert], max: 5 },
  addJobAlert: { id: "cmalert00000000000002", district: null, category: "agriculture" },
  deleteJobAlert: null,

  getMyReviews: {
    rating: { average: 5, count: 1 },
    pending: [{ job: { id: harvestJob.id, title: harvestJob.title, completedAt: "2026-12-06T14:00:00.000Z" }, subject: restaurantOwner }],
    received: [reviewOfSeeker],
    written: [{ ...reviewOfRestaurant, subject: restaurantOwner }],
  },
  createReview: { ...reviewOfRestaurant, id: "cmreview0000000000003", jobTitle: harvestJob.title, createdAt: "2026-12-24T15:15:00.000Z", subject: restaurantOwner },

  getSessions: {
    items: [
      { id: "session-example-1", kind: "MOBILE", deviceName: "iPhone 15", createdAt: "2026-12-01T09:00:00.000Z", lastUsedAt: "2026-12-24T06:00:00.000Z", current: true },
      { id: "session-example-2", kind: "WEB", deviceName: null, createdAt: "2026-12-10T10:55:00.000Z", lastUsedAt: "2026-12-12T08:10:00.000Z", current: false },
    ],
  },
  deleteSession: null,
  setPushToken: null,

  getNotifications: {
    items: [
      {
        id: "cmnotification0000003",
        type: "NEW_OFFER",
        read: false,
        createdAt: offer.createdAt,
        actorName: restaurant.name,
        job: { id: waiterJob.id, title: waiterJob.title },
        rejectReason: null,
        application: null,
        offer: { id: offer.id, status: "PENDING" },
      },
      {
        id: "cmnotification0000002",
        type: "APPLICATION_STATUS",
        read: false,
        createdAt: application.updatedAt,
        actorName: market.name,
        job: { id: salesJob.id, title: salesJob.title },
        rejectReason: null,
        application: { id: application.id, status: "REVIEWED" },
        offer: null,
      },
      {
        id: "cmnotification0000001",
        type: "APPLICATION_STATUS",
        read: true,
        createdAt: "2026-12-02T07:45:00.000Z",
        actorName: restaurant.name,
        job: { id: harvestJob.id, title: harvestJob.title },
        rejectReason: null,
        application: { id: "cmapplication00000002", status: "ACCEPTED" },
        offer: null,
      },
    ],
    nextCursor: null,
    unreadCount: 2,
  },
  readNotifications: { unreadCount: 0 },

  createUpload: {
    id: "cmupload0000000000001",
    url: "https://storage.example.com/uploads/cmupload0000000000001?signature=example",
    method: "PUT",
    headers: { "Content-Type": "application/pdf" },
    expiresAt: "2026-12-24T15:30:00.000Z",
  },
  completeUpload: { id: "cmupload0000000000001", purpose: "RESUME", status: "READY", fileName: resume.fileName, mimeType: resume.mimeType, size: resume.size },
  getResumeFile: null,

  createReport: null,
} satisfies { [Key in EndpointKey]: ResponseOf<Key> };

const requestId = "req_example_7f3a";

/** One error answer per code */
export const errorExamples = {
  UNAUTHENTICATED: { error: { code: "UNAUTHENTICATED", fields: { form: "invalidCredentials" }, requestId } },
  FORBIDDEN: { error: { code: "FORBIDDEN", fields: { form: "seekersOnly" }, requestId } },
  NOT_FOUND: { error: { code: "NOT_FOUND", requestId } },
  CONFLICT: { error: { code: "CONFLICT", fields: { phone: "phoneTaken" }, requestId } },
  TOO_LARGE: { error: { code: "TOO_LARGE", fields: { size: "resumeTooLarge" }, requestId } },
  VALIDATION: { error: { code: "VALIDATION", fields: { phone: "phoneInvalid", password: "passwordShort" }, requestId } },
  UPDATE_REQUIRED: { error: { code: "UPDATE_REQUIRED", requestId } },
  RATE_LIMITED: { error: { code: "RATE_LIMITED", fields: { form: "tooManyAttempts" }, requestId } },
  INTERNAL: { error: { code: "INTERNAL", requestId } },
} satisfies Record<ErrorCode, ErrorResponse>;
