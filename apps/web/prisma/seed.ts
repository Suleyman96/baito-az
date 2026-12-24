import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type ContactMethod, type EmploymentType, type Prisma } from "../src/generated/prisma/client";
import { site, type DistrictSlug } from "../src/config/site";
import { companyNameKey } from "../src/lib/company-name";
import { pickJobPosition, type Point } from "../src/lib/geo";
import { monthlyExpiry, oneDayExpiry } from "../src/lib/job-expiry";
import { assertOnlyDemoAccounts, planSeed } from "./seed-guard";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const jobs: {
  title: string;
  description: string;
  type: EmploymentType;
  salary: [number | null, number | null];
  category: string;
  location: [DistrictSlug, string];
  company: 0 | 1;
  /** The employer placed a pin, or confirmed the work is at the company; otherwise the town or district is used */
  pin?: Point;
  atCompany?: boolean;
  /** Otherwise the company's phone is shown */
  contact?: { contactMethod: ContactMethod; contactPhone?: string };
}[] = [
  { title: "Satış məsləhətçisi", description: "Mağazada müştərilərə xidmət, kassa ilə iş. Təcrübə tələb olunmur, təlim veriləcək.", type: "FULL_TIME", salary: [450, 600], category: "sales", location: ["zaqatala", "Zaqatala şəhəri"], company: 0, atCompany: true, contact: { contactMethod: "PHONE", contactPhone: "+994500000011" } },
  { title: "Kassir (axşam növbəsi)", description: "Həftədə 4 gün, 18:00–23:00. Tələbələr üçün uyğundur.", type: "PART_TIME", salary: [300, 350], category: "sales", location: ["zaqatala", "Zaqatala şəhəri"], company: 0, pin: { latitude: 41.6298, longitude: 46.6447 }, contact: { contactMethod: "WHATSAPP", contactPhone: "+994500000012" } },
  { title: "Anbar işçisi", description: "Malların qəbulu və yerləşdirilməsi. Fiziki cəhətdən sağlam olmaq.", type: "FULL_TIME", salary: [500, null], category: "other", location: ["zaqatala", "Əliabad qəsəbəsi"], company: 0 },
  { title: "Ofisiant", description: "Restoranda ofisiant. Nəzakətli ünsiyyət, komanda işi.", type: "PART_TIME", salary: [250, 400], category: "service", location: ["sheki", "Şəki şəhəri"], company: 1 },
  { title: "Aşpaz köməkçisi", description: "Mətbəxdə hazırlıq işləri. Yemək və iş geyimi təmin olunur.", type: "FULL_TIME", salary: [450, 550], category: "service", location: ["sheki", "Şəki şəhəri"], company: 1, contact: { contactMethod: "SITE_ONLY" } },
  { title: "Fındıq bağında mövsümi işçi", description: "Avqust–sentyabr ayları fındıq yığımı. Nəqliyyat təmin olunur.", type: "PART_TIME", salary: [null, null], category: "agriculture", location: ["qax", "İlisu"], company: 1 },
  { title: "Sürücü (B kateqoriya)", description: "Məhsulların kəndlərə çatdırılması. Ən azı 2 il sürücülük təcrübəsi.", type: "FULL_TIME", salary: [600, 700], category: "transport", location: ["balaken", "Katex"], company: 0 },
  { title: "İngilis dili müəllimi", description: "Uşaqlar üçün kurs, həftədə 3 gün.", type: "PART_TIME", salary: [400, null], category: "education", location: ["balaken", "Balakən şəhəri"], company: 1 },
  { title: "Kompüter operatoru", description: "Sənədlərin hazırlanması, Excel və Word biliyi.", type: "FULL_TIME", salary: [500, 600], category: "office", location: ["qax", "Qax şəhəri"], company: 0 },
  { title: "Veb sayt dəstəyi (uzaqdan)", description: "Mağazanın onlayn kataloqunun yenilənməsi. HTML/CSS əsas bilikləri.", type: "PART_TIME", salary: [300, 500], category: "it", location: ["zaqatala", "Car"], company: 0 },
];

/**
 * Made-up job seekers with a public work profile, so the directory has something to show. "Nümunə" means "sample".
 * `review`: a job at one of the companies that they completed, and what its owner wrote about them.
 */
const workers: {
  email: string;
  name: string;
  profile: Omit<Prisma.WorkerProfileUncheckedCreateInput, "userId" | "visible" | "district" | "locationId"> & { district: DistrictSlug };
  village: string;
  review?: { employer: string; job: string; category: string; rating: number; comment: string };
}[] = [
  {
    email: "worker.waiter@baito.test",
    name: "Aysel Nümunə",
    village: "Şəki şəhəri",
    profile: { district: "sheki", primaryProfession: "waiter", additionalProfessions: ["barista"], experienceYears: 3, ageRange: "18-24", bio: "Nümunə profil. Toy və banketlərdə ofisiant işləmişəm.", workTypes: ["ONE_DAY", "PART_TIME"], availableWeekdays: false, availableWeekends: true, availableDays: ["SAT", "SUN"], expectedPay: 6, expectedPayPeriod: "HOUR" },
    review: { employer: "restoran@baito.test", job: "Banket üçün ofisiant", category: "service", rating: 5, comment: "Vaxtında gəldi, qonaqlarla çox nəzakətli idi." },
  },
  {
    email: "worker.gardener@baito.test",
    name: "Elvin Nümunə",
    village: "Car",
    profile: { district: "zaqatala", primaryProfession: "gardener", additionalProfessions: ["yard_worker"], experienceYears: 8, ageRange: "35-44", bio: "Nümunə profil. Ağac budama, həyət və bağ işləri görürəm.", workTypes: ["ONE_DAY"], preferredDistricts: ["balaken"], maxCommuteKm: 30, availableWeekdays: true, availableWeekends: true, availableDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"], expectedPay: 40, expectedPayPeriod: "DAY" },
    review: { employer: "market@baito.test", job: "Mağazanın həyətinin təmizlənməsi", category: "other", rating: 4, comment: "İşini səliqəli gördü, yenə çağırarıq." },
  },
  {
    email: "worker.electrician@baito.test",
    name: "Orxan Nümunə",
    village: "Zaqatala şəhəri",
    profile: { district: "zaqatala", primaryProfession: "electrician", additionalProfessions: [], experienceYears: 12, ageRange: "45-54", bio: "Nümunə profil. Evlərdə elektrik xətlərinin çəkilməsi və təmiri.", workTypes: ["FULL_TIME", "ONE_DAY"], maxCommuteKm: 50, availableWeekdays: true, availableWeekends: false, availableDays: ["MON", "TUE", "WED", "THU", "FRI"], expectedPay: 700, expectedPayPeriod: "MONTH" },
  },
  {
    email: "worker.driver@baito.test",
    name: "Tural Nümunə",
    village: "Balakən şəhəri",
    profile: { district: "balaken", primaryProfession: "driver", additionalProfessions: ["courier"], experienceYears: 5, ageRange: "25-34", bio: "Nümunə profil. B və C kateqoriyalı sürücülük vəsiqəm var.", workTypes: ["FULL_TIME", "PART_TIME"], preferredDistricts: ["zaqatala", "qax"], willingToRelocate: true, availableWeekdays: true, availableWeekends: true, availableDays: ["MON", "TUE", "WED", "THU", "FRI", "SAT"], expectedPay: 650, expectedPayPeriod: "MONTH" },
  },
  {
    email: "worker.cleaner@baito.test",
    name: "Sevinc Nümunə",
    village: "Qax şəhəri",
    profile: { district: "qax", primaryProfession: "cleaner", additionalProfessions: ["housekeeper"], experienceYears: 4, ageRange: "35-44", bio: "Nümunə profil. Ev və ofis təmizliyi.", workTypes: ["ONE_DAY", "PART_TIME"], availableWeekdays: true, availableWeekends: false, availableDays: ["MON", "WED", "FRI"], expectedPay: 30, expectedPayPeriod: "DAY" },
  },
  {
    email: "worker.loader@baito.test",
    name: "Murad Nümunə",
    village: "İlisu",
    profile: { district: "qax", primaryProfession: "loader", additionalProfessions: ["laborer"], ageRange: "18-24", bio: "Nümunə profil. Tələbəyəm, həftə sonu işləyə bilərəm.", workTypes: ["ONE_DAY"], availableWeekdays: false, availableWeekends: true, availableDays: ["SAT", "SUN"] },
  },
];

/** Needs the demo companies, categories and places */
async function seedWorkers(passwordHash: string) {
  for (const { email, name, profile, village, review } of workers) {
    const location = await db.location.findFirstOrThrow({ where: { name: village, district: { slug: profile.district } } });
    const { id } = await db.user.create({
      data: { email, name, role: "SEEKER", passwordHash, workerProfile: { create: { ...profile, visible: true, locationId: location.id } } },
    });
    if (!review) continue;

    const [company, category] = await Promise.all([
      db.company.findFirstOrThrow({ where: { owner: { email: review.employer } } }),
      db.category.findUniqueOrThrow({ where: { slug: review.category } }),
    ]);
    const workStart = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    workStart.setUTCHours(6, 0, 0, 0);
    await db.job.create({
      data: {
        title: review.job,
        description: "Tamamlanmış nümunə iş.",
        employmentType: "ONE_DAY",
        workStart,
        durationHours: 5,
        workersNeeded: 1,
        salaryMin: 40,
        payPeriod: "JOB",
        status: "COMPLETED",
        createdAt: new Date(workStart.getTime() - 5 * 24 * 60 * 60 * 1000),
        publishedAt: new Date(workStart.getTime() - 5 * 24 * 60 * 60 * 1000),
        expiresAt: oneDayExpiry(workStart),
        completedAt: new Date(workStart.getTime() + 24 * 60 * 60 * 1000),
        companyId: company.id,
        categoryId: category.id,
        locationId: location.id,
        applications: { create: { userId: id, status: "ACCEPTED" } },
        reviews: { create: { authorId: company.ownerId, subjectId: id, rating: review.rating, comment: review.comment } },
      },
    });
  }
}

async function main() {
  // The seed deletes every user, job and application, so it first makes sure that this is the place for it
  const plan = planSeed(process.env);
  if (plan.remote) await assertOnlyDemoAccounts(db);

  // Start from a clean slate so the seed can be re-run safely
  await db.application.deleteMany();
  // Notifications and CVs go with their users and applications; listed here to keep the order obvious
  await db.notification.deleteMany();
  await db.resume.deleteMany();
  // These outlive the users and jobs they point to
  await db.report.deleteMany();
  await db.upload.deleteMany();
  // Uploaded images (job images go with their jobs; profile photos would otherwise be left behind)
  await db.image.deleteMany();
  await db.job.deleteMany();
  await db.company.deleteMany();
  await db.user.deleteMany();

  for (const slug of site.categories) {
    await db.category.upsert({ where: { slug }, update: {}, create: { slug } });
  }
  // Districts, places and their points are loaded by the all_regions and place_points migrations, not here

  const passwordHash = await bcrypt.hash(plan.password, 10);

  await db.user.create({
    data: { email: "admin@baito.test", name: "Admin", role: "ADMIN", passwordHash },
  });
  const seeker = await db.user.create({
    data: { email: "seeker@baito.test", phone: "+994501110001", name: "Əli Məmmədov", role: "SEEKER", passwordHash },
  });

  const companies = await Promise.all(
    [
      { email: "market@baito.test", owner: "Rəşad Həsənov", name: "Bərəkət Market", phone: "+994 50 000 00 01", point: { latitude: 41.6325, longitude: 46.6412 } },
      { email: "restoran@baito.test", owner: "Leyla Quliyeva", name: "Dağ Restoranı", phone: "+994 50 000 00 02", point: null },
      // A private person: no company name, posts under their own name
      { email: "private@baito.test", owner: "Kamran Əliyev", name: null, phone: "+994 50 000 00 03", point: null },
    ].map((c) =>
      db.company.create({
        data: {
          name: c.name ?? c.owner,
          // Same key sign-up sets, so demo company names are taken like real ones
          nameKey: c.name ? companyNameKey(c.name) : null,
          phone: c.phone,
          ...c.point,
          owner: { create: { email: c.email, name: c.owner, role: "EMPLOYER", passwordHash } },
        },
      }),
    ),
  );

  const categories = await db.category.findMany();
  const locations = await db.location.findMany({ include: { district: true } });
  const place = (district: DistrictSlug, name: string) => locations.find((l) => l.district.slug === district && l.name === name)!;
  const saved: string[] = [];

  for (const [i, job] of jobs.entries()) {
    // Spread creation dates so "newest first" ordering is visible; each was published when posted
    const createdAt = new Date(Date.now() - i * 1000 * 60 * 60 * 20);
    const company = companies[job.company];
    const location = place(...job.location);
    const { id } = await db.job.create({
      data: {
        title: job.title,
        description: job.description,
        employmentType: job.type,
        salaryMin: job.salary[0],
        salaryMax: job.salary[1],
        ...job.contact,
        status: "ACTIVE",
        companyId: company.id,
        categoryId: categories.find((c) => c.slug === job.category)!.id,
        locationId: location.id,
        ...pickJobPosition({
          privatePerson: company.nameKey === null,
          pin: job.pin,
          company,
          workIsAtCompany: job.atCompany,
          village: location,
          district: location.district,
        }),
        createdAt,
        publishedAt: createdAt,
        expiresAt: monthlyExpiry(createdAt),
      },
    });
    if (i < 3) saved.push(id);
  }

  // One-day jobs a few days ahead (Baku time, UTC+4), so they stay visible after seeding
  const daysAhead = (days: number, hour: number) => {
    const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    d.setUTCHours(hour - 4, 0, 0, 0);
    return d;
  };
  const oneDayJobs = [
    { title: "Həyət təmizləmə işi", description: "Böyük həyətin yarpaqlardan və budaqlardan təmizlənməsi. Alətlər verilir.", start: daysAhead(4, 10), hours: 5, workers: 2, pay: 40, period: "JOB" as const, district: "zaqatala" as const, village: "Car", status: "ACTIVE" as const, company: 1 },
    { title: "Toy üçün ofisiant", description: "Toy məclisində xidmət. Ağ köynək, qara şalvar.", start: daysAhead(6, 17), hours: 7, workers: 4, pay: 6, period: "HOUR" as const, category: "service", district: "sheki" as const, village: "Şəki şəhəri", status: "ACTIVE" as const, company: 1 },
    // At a private person's home: the pin is saved rounded
    { title: "Bağda ağac budama", description: "Həyətyanı bağda meyvə ağaclarının budanması. Alətlər verilir.", start: daysAhead(5, 9), hours: 4, workers: 1, pay: 35, period: "JOB" as const, district: "zaqatala" as const, village: "Zaqatala şəhəri", status: "ACTIVE" as const, company: 2, pin: { latitude: 41.6274, longitude: 46.6368 } },
    // Waits in the admin review queue
    { title: "Mebel daşınması", description: "İkimərtəbəli evdən mebelin yük maşınına yüklənməsi.", start: daysAhead(3, 9), hours: 3, workers: 3, pay: 25, period: "JOB" as const, district: "qax" as const, village: "İlisu", status: "PENDING" as const, company: 1 },
  ];
  for (const job of oneDayJobs) {
    const company = companies[job.company];
    const location = place(job.district, job.village);
    const { id } = await db.job.create({
      data: {
        title: job.title,
        description: job.description,
        employmentType: "ONE_DAY",
        workStart: job.start,
        durationHours: job.hours,
        workersNeeded: job.workers,
        salaryMin: job.pay,
        payPeriod: job.period,
        status: job.status,
        expiresAt: oneDayExpiry(job.start),
        ...(job.status === "ACTIVE" ? { publishedAt: new Date() } : {}),
        companyId: company.id,
        categoryId: categories.find((c) => c.slug === (job.category ?? "other"))!.id,
        locationId: location.id,
        ...pickJobPosition({ privatePerson: company.nameKey === null, pin: job.pin, village: location, district: location.district }),
      },
    });
    if (company.nameKey === null) saved.push(id);
  }

  // One of them is closed: it stays in the saved list
  await db.savedJob.createMany({
    data: saved.map((jobId, i) => ({ userId: seeker.id, jobId, createdAt: new Date(Date.now() - i * 60 * 60 * 1000) })),
  });
  await db.job.update({ where: { id: saved[2] }, data: { status: "CLOSED" } });

  await seedWorkers(passwordHash);

  console.log(`Seeded ${jobs.length + oneDayJobs.length} jobs, ${saved.length} saved by the demo job seeker. The demo accounts are in the README.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
