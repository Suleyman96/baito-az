// Email content and delivery decisions for notifications; no database here, so it is unit-tested

import type { Locale } from "@/i18n/config";
import { t } from "@/lib/format";

/** idempotencyKey: the same key sends at most once (within 24 hours at Resend), so a retry never emails twice */
export type Email = { to: string; subject: string; text: string; idempotencyKey?: string };
export type Mailer = { configured: boolean; send(email: Email): Promise<void> };
export type EmailStatusValue = "PENDING" | "SENT" | "FAILED" | "NOT_CONFIGURED" | "NO_ADDRESS";

/** Public address of the site, for links in emails */
export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

/** The email to an employer. No CV is attached: the link leads to the application, behind login. */
export function buildApplicationEmail(input: { to: string; applicantName: string; jobTitle: string; appliedAt: Date; link: string }): Email {
  const date = new Intl.DateTimeFormat("az", { timeZone: "Asia/Baku", dateStyle: "long", timeStyle: "short" }).format(input.appliedAt);
  return {
    to: input.to,
    subject: `Yeni müraciət: ${input.jobTitle}`,
    text: [
      "Salam,",
      "",
      `«${input.jobTitle}» elanınıza yeni müraciət gəldi.`,
      "",
      `Namizəd: ${input.applicantName}`,
      `Tarix: ${date}`,
      "",
      `Müraciətə baxmaq üçün (hesabınıza daxil olmaq lazımdır):`,
      input.link,
      "",
      "Baito",
    ].join("\n"),
  };
}

const WITHDRAWAL_TEXTS: Record<Locale, { subject: string; hello: string; news: string; candidate: string; date: string; note: string; link: string }> = {
  az: {
    subject: "Müraciət geri götürüldü: {job}",
    hello: "Salam,",
    news: "Namizəd «{job}» elanınıza göndərdiyi müraciəti geri götürdü.",
    candidate: "Namizəd",
    date: "Tarix",
    note: "Namizədin CV-si, mesajı və əlaqə məlumatları artıq göstərilmir.",
    link: "Müraciətə baxmaq üçün (hesabınıza daxil olmaq lazımdır):",
  },
  en: {
    subject: "Application withdrawn: {job}",
    hello: "Hello,",
    news: "A candidate withdrew their application for your job “{job}”.",
    candidate: "Candidate",
    date: "Date",
    note: "Their CV, message and contact details are no longer shown.",
    link: "See the application (you need to log in):",
  },
  ru: {
    subject: "Отклик отозван: {job}",
    hello: "Здравствуйте!",
    news: "Кандидат отозвал свой отклик на ваше объявление «{job}».",
    candidate: "Кандидат",
    date: "Дата",
    note: "Резюме, сообщение и контакты кандидата больше не показываются.",
    link: "Посмотреть отклик (нужно войти в аккаунт):",
  },
  ja: {
    subject: "応募が取り下げられました：{job}",
    hello: "こんにちは。",
    news: "求人「{job}」への応募が、応募者により取り下げられました。",
    candidate: "応募者",
    date: "日時",
    note: "応募者の履歴書、メッセージ、連絡先は表示されなくなりました。",
    link: "応募を見る（ログインが必要です）：",
  },
};

/** The email to an employer whose applicant took back their application. */
export function buildWithdrawalEmail(input: { to: string; applicantName: string; jobTitle: string; withdrawnAt: Date; link: string; lang: Locale }): Email {
  const text = WITHDRAWAL_TEXTS[input.lang];
  const date = new Intl.DateTimeFormat(input.lang, { timeZone: "Asia/Baku", dateStyle: "long", timeStyle: "short" }).format(input.withdrawnAt);
  return {
    to: input.to,
    subject: t(text.subject, { job: input.jobTitle }),
    text: [
      text.hello,
      "",
      t(text.news, { job: input.jobTitle }),
      "",
      `${text.candidate}: ${input.applicantName}`,
      `${text.date}: ${date}`,
      "",
      text.note,
      "",
      text.link,
      input.link,
      "",
      "Baito",
    ].join("\n"),
  };
}

const ANSWER_TEXTS: Record<Locale, { subject: string; hello: string; news: string; link: string }> = {
  az: {
    subject: "«{job}» elanına müraciətinizə cavab var",
    hello: "Salam,",
    news: "İşəgötürən «{job}» elanına göndərdiyiniz müraciətə cavab verdi.",
    link: "Cavaba baxmaq üçün (hesabınıza daxil olmaq lazımdır):",
  },
  en: {
    subject: "There is an answer to your application for “{job}”",
    hello: "Hello,",
    news: "The employer answered your application for the job “{job}”.",
    link: "See the answer (you need to log in):",
  },
  ru: {
    subject: "Ответ на ваш отклик: {job}",
    hello: "Здравствуйте!",
    news: "Работодатель ответил на ваш отклик на объявление «{job}».",
    link: "Посмотреть ответ (нужно войти в аккаунт):",
  },
  ja: {
    subject: "求人「{job}」への応募に返答がありました",
    hello: "こんにちは。",
    news: "求人「{job}」への応募に、雇用主から返答がありました。",
    link: "返答を見る（ログインが必要です）：",
  },
};

/** The email to a job seeker whose application was accepted or rejected. It does not say which: that is behind login. */
export function buildAnswerEmail(input: { to: string; jobTitle: string; link: string; lang: Locale; idempotencyKey: string }): Email {
  const text = ANSWER_TEXTS[input.lang];
  return {
    to: input.to,
    subject: t(text.subject, { job: input.jobTitle }),
    text: [text.hello, "", t(text.news, { job: input.jobTitle }), "", text.link, input.link, "", "Baito"].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

type OfferText = { subject: string; news: string; subjectNoJob: string; newsNoJob: string; link: string };
const OFFER_TEXTS: Record<Locale, { hello: string; offer: OfferText; reply: OfferText; cancel: OfferText }> = {
  az: {
    hello: "Salam,",
    offer: {
      subject: "Sizə iş təklifi gəldi: {job}",
      news: "İşəgötürən sizə «{job}» elanı üzrə iş təklifi göndərdi.",
      subjectNoJob: "Sizə iş təklifi gəldi",
      newsNoJob: "İşəgötürən sizə iş təklifi göndərdi.",
      link: "Təklifi oxuyub cavab vermək üçün (hesabınıza daxil olmaq lazımdır):",
    },
    reply: {
      subject: "İş təklifinizə cavab var: {job}",
      news: "«{job}» elanı üzrə göndərdiyiniz iş təklifinə cavab gəldi.",
      subjectNoJob: "İş təklifinizə cavab var",
      newsNoJob: "Göndərdiyiniz iş təklifinə cavab gəldi.",
      link: "Cavaba baxmaq üçün (hesabınıza daxil olmaq lazımdır):",
    },
    cancel: {
      subject: "Razılaşdırılmış iş ləğv edildi: {job}",
      news: "«{job}» elanı üzrə razılaşdırılmış iş ləğv edildi.",
      subjectNoJob: "Razılaşdırılmış iş ləğv edildi",
      newsNoJob: "İş təklifi üzrə razılaşdırılmış iş ləğv edildi.",
      link: "Ətraflı baxmaq üçün (hesabınıza daxil olmaq lazımdır):",
    },
  },
  en: {
    hello: "Hello,",
    offer: {
      subject: "You have a job offer: {job}",
      news: "An employer sent you an offer for the job “{job}”.",
      subjectNoJob: "You have a job offer",
      newsNoJob: "An employer sent you a job offer.",
      link: "Read the offer and answer it (you need to log in):",
    },
    reply: {
      subject: "Answer to your job offer: {job}",
      news: "Your offer for the job “{job}” was answered.",
      subjectNoJob: "Answer to your job offer",
      newsNoJob: "The job offer you sent was answered.",
      link: "See the answer (you need to log in):",
    },
    cancel: {
      subject: "The agreed work was cancelled: {job}",
      news: "The work agreed on for the job “{job}” was cancelled.",
      subjectNoJob: "The agreed work was cancelled",
      newsNoJob: "The work agreed on in a job offer was cancelled.",
      link: "See more (you need to log in):",
    },
  },
  ru: {
    hello: "Здравствуйте!",
    offer: {
      subject: "Вам предложили работу: {job}",
      news: "Работодатель отправил вам предложение по объявлению «{job}».",
      subjectNoJob: "Вам предложили работу",
      newsNoJob: "Работодатель отправил вам предложение работы.",
      link: "Прочитать предложение и ответить (нужно войти в аккаунт):",
    },
    reply: {
      subject: "Есть ответ на ваше предложение: {job}",
      news: "На ваше предложение по объявлению «{job}» пришёл ответ.",
      subjectNoJob: "Есть ответ на ваше предложение",
      newsNoJob: "На отправленное вами предложение работы пришёл ответ.",
      link: "Посмотреть ответ (нужно войти в аккаунт):",
    },
    cancel: {
      subject: "Договорённость о работе отменена: {job}",
      news: "Договорённость по объявлению «{job}» отменена.",
      subjectNoJob: "Договорённость о работе отменена",
      newsNoJob: "Договорённость по предложению работы отменена.",
      link: "Подробнее (нужно войти в аккаунт):",
    },
  },
  ja: {
    hello: "こんにちは。",
    offer: {
      subject: "仕事のオファーが届きました：{job}",
      news: "雇用主から、求人「{job}」のオファーが届きました。",
      subjectNoJob: "仕事のオファーが届きました",
      newsNoJob: "雇用主から仕事のオファーが届きました。",
      link: "オファーを読んで返答する（ログインが必要です）：",
    },
    reply: {
      subject: "オファーに返答がありました：{job}",
      news: "求人「{job}」のオファーに返答がありました。",
      subjectNoJob: "オファーに返答がありました",
      newsNoJob: "送信した仕事のオファーに返答がありました。",
      link: "返答を見る（ログインが必要です）：",
    },
    cancel: {
      subject: "決まっていた仕事がキャンセルされました：{job}",
      news: "求人「{job}」で決まっていた仕事がキャンセルされました。",
      subjectNoJob: "決まっていた仕事がキャンセルされました",
      newsNoJob: "オファーで決まっていた仕事がキャンセルされました。",
      link: "詳しく見る（ログインが必要です）：",
    },
  },
};

/**
 * The email about a job offer: `offer` to the job seeker who received it, `reply` to the employer whose offer was
 * answered, `cancel` to the other side when an accepted one was called off. It names the job, if the offer is about one, but no person, message or decision: those are behind login.
 */
export function buildOfferEmail(input: { to: string; kind: "offer" | "reply" | "cancel"; jobTitle: string | null; link: string; lang: Locale; idempotencyKey: string }): Email {
  const { hello, [input.kind]: text } = OFFER_TEXTS[input.lang];
  const [subject, news] =
    input.jobTitle === null ? [text.subjectNoJob, text.newsNoJob] : [text.subject, text.news].map((line) => t(line, { job: input.jobTitle! }));
  return {
    to: input.to,
    subject,
    text: [hello, "", news, "", text.link, input.link, "", "Baito"].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

const MESSAGE_TEXTS: Record<Locale, { subject: string; hello: string; news: string; link: string }> = {
  az: {
    subject: "Baito-da yeni mesajınız var",
    hello: "Salam,",
    news: "Baito-da sizə yeni mesaj yazılıb və siz onu hələ oxumamısınız.",
    link: "Mesajı oxuyub cavab vermək üçün (hesabınıza daxil olmaq lazımdır):",
  },
  en: {
    subject: "You have a new message on Baito",
    hello: "Hello,",
    news: "Someone wrote to you on Baito, and you have not read it yet.",
    link: "Read the message and answer it (you need to log in):",
  },
  ru: {
    subject: "У вас новое сообщение на Baito",
    hello: "Здравствуйте!",
    news: "Вам написали на Baito, и вы ещё не прочитали сообщение.",
    link: "Прочитать сообщение и ответить (нужно войти в аккаунт):",
  },
  ja: {
    subject: "Baitoに新しいメッセージがあります",
    hello: "こんにちは。",
    news: "Baitoで、まだ読んでいない新しいメッセージが届いています。",
    link: "メッセージを読んで返信する（ログインが必要です）：",
  },
};

/** The email about a message that was not read at once. Neither who wrote it nor what: that is behind login. */
export function buildMessageEmail(input: { to: string; link: string; lang: Locale; idempotencyKey: string }): Email {
  const text = MESSAGE_TEXTS[input.lang];
  return {
    to: input.to,
    subject: text.subject,
    text: [text.hello, "", text.news, "", text.link, input.link, "", "Baito"].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

const NEW_JOBS_TEXTS: Record<Locale, { subject: string; hello: string; news: string; more: string; link: string; stop: string }> = {
  az: {
    subject: "Sizin üçün yeni elanlar: {count}",
    hello: "Salam,",
    news: "Baito-da yandırdığınız bildirişə uyğun yeni elanlar var:",
    more: "Və daha {count} elan:",
    link: "Bütün bildirişlər (hesabınıza daxil olmaq lazımdır):",
    stop: "Bu məktubları istəmirsinizsə, bildirişi burada silin:",
  },
  en: {
    subject: "New jobs for you: {count}",
    hello: "Hello,",
    news: "There are new jobs on Baito that match your alert:",
    more: "And {count} more:",
    link: "All notifications (you need to log in):",
    stop: "To stop these emails, remove the alert here:",
  },
  ru: {
    subject: "Новые объявления для вас: {count}",
    hello: "Здравствуйте!",
    news: "На Baito появились объявления по вашему уведомлению:",
    more: "И ещё {count}:",
    link: "Все уведомления (нужно войти в аккаунт):",
    stop: "Чтобы не получать эти письма, удалите уведомление здесь:",
  },
  ja: {
    subject: "条件に合う新しい求人：{count}件",
    hello: "こんにちは。",
    news: "Baitoに、お知らせの条件に合う新しい求人があります。",
    more: "ほか{count}件：",
    link: "すべてのお知らせ（ログインが必要です）：",
    stop: "このメールを止めるには、こちらでお知らせを削除してください：",
  },
};

/** The daily email to a job seeker about new jobs of their alerts. `more`: how many it does not name. */
export function buildNewJobsEmail(input: { to: string; jobs: { title: string; link: string }[]; more: number; listLink: string; alertsLink: string; lang: Locale; idempotencyKey: string }): Email {
  const text = NEW_JOBS_TEXTS[input.lang];
  return {
    to: input.to,
    subject: t(text.subject, { count: input.jobs.length + input.more }),
    text: [
      text.hello, "", text.news, "",
      ...input.jobs.flatMap(({ title, link }) => [title, link, ""]),
      ...(input.more > 0 ? [t(text.more, { count: input.more })] : []),
      text.link, input.listLink, "", text.stop, input.alertsLink, "", "Baito",
    ].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

type ReviewText = { subject: string; news: string };
const REVIEW_TEXTS: Record<Locale, { hello: string; approved: ReviewText; rejected: ReviewText; reason: string; edit: string; link: string }> = {
  az: {
    hello: "Salam,",
    approved: { subject: "Elanınız təsdiqləndi: {job}", news: "«{job}» elanınız təsdiqləndi və saytda görünür." },
    rejected: { subject: "Elanınız təsdiqlənmədi: {job}", news: "«{job}» elanınız təsdiqlənmədi və saytda görünmür." },
    reason: "Səbəb: {reason}",
    edit: "Elanı redaktə edib yenidən yoxlamaya göndərə bilərsiniz.",
    link: "«Elanlarım» səhifəsi (hesabınıza daxil olmaq lazımdır):",
  },
  en: {
    hello: "Hello,",
    approved: { subject: "Your job was approved: {job}", news: "Your job “{job}” was approved and is now on the site." },
    rejected: { subject: "Your job was not approved: {job}", news: "Your job “{job}” was not approved and is not shown on the site." },
    reason: "Reason: {reason}",
    edit: "You can edit the job and send it for review again.",
    link: "Your jobs (you need to log in):",
  },
  ru: {
    hello: "Здравствуйте!",
    approved: { subject: "Объявление одобрено: {job}", news: "Ваше объявление «{job}» одобрено и опубликовано на сайте." },
    rejected: { subject: "Объявление не одобрено: {job}", news: "Ваше объявление «{job}» не одобрено и не показывается на сайте." },
    reason: "Причина: {reason}",
    edit: "Вы можете изменить объявление и снова отправить его на проверку.",
    link: "Ваши объявления (нужно войти в аккаунт):",
  },
  ja: {
    hello: "こんにちは。",
    approved: { subject: "求人が承認されました：{job}", news: "求人「{job}」が承認され、サイトに掲載されました。" },
    rejected: { subject: "求人が承認されませんでした：{job}", news: "求人「{job}」は承認されなかったため、サイトに掲載されていません。" },
    reason: "理由：{reason}",
    edit: "求人を編集して、もう一度審査に出すことができます。",
    link: "あなたの求人（ログインが必要です）：",
  },
};

/** The email to an employer whose job an admin approved or rejected. `reason`: the admin's, when they gave one. */
export function buildReviewEmail(input: { to: string; jobTitle: string; approved: boolean; reason: string | null; link: string; lang: Locale; idempotencyKey: string }): Email {
  const text = REVIEW_TEXTS[input.lang];
  const { subject, news } = input.approved ? text.approved : text.rejected;
  const more = input.approved ? [] : [...(input.reason ? [t(text.reason, { reason: input.reason })] : []), "", text.edit];
  return {
    to: input.to,
    subject: t(subject, { job: input.jobTitle }),
    text: [text.hello, "", t(news, { job: input.jobTitle }), ...more, "", text.link, input.link, "", "Baito"].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

/** The email to an employer whose job was archived at the end of its listing period. */
export function buildArchiveEmail(input: { to: string; jobTitle: string; jobType: string; archivedAt: Date; link: string; idempotencyKey: string }): Email {
  const date = new Intl.DateTimeFormat("az", { timeZone: "Asia/Baku", dateStyle: "long", timeStyle: "short" }).format(input.archivedAt);
  return {
    to: input.to,
    subject: `Elan arxivə keçirildi: ${input.jobTitle}`,
    text: [
      "Salam,",
      "",
      `«${input.jobTitle}» elanınızın müddəti bitdi və o, avtomatik arxivə keçirildi.`,
      "",
      `Elan: ${input.jobTitle}`,
      `Növ: ${input.jobType}`,
      `Arxivə keçirilmə tarixi: ${date}`,
      "",
      "Elan artıq saytda görünmür və yeni müraciət qəbul etmir. Əvvəlki müraciətlər silinmir, onlara baxa bilərsiniz.",
      "",
      "Elanı «Elanlarım» səhifəsində yenidən aktivləşdirə bilərsiniz (hesabınıza daxil olmaq lazımdır):",
      input.link,
      "",
      "Baito",
    ].join("\n"),
    idempotencyKey: input.idempotencyKey,
  };
}

/** The email to an admin: how many jobs and reports wait for them. Nothing about their content, which is behind login. */
export function buildAdminEmail({ to, jobs, reports, link }: { to: string; jobs: number; reports: number; link: string }): Email {
  const waiting = [...(jobs > 0 ? [`${jobs} elan`] : []), ...(reports > 0 ? [`${reports} şikayət`] : [])].join(", ");
  return {
    to,
    subject: `Yoxlama gözləyir: ${waiting}`,
    text: ["Salam,", "", `Saytda yoxlamanızı gözləyir: ${waiting}.`, "", "Baxmaq üçün (hesabınıza daxil olmaq lazımdır):", link, "", "Baito"].join("\n"),
  };
}

/**
 * Tries to email one notification and says what to record. Never throws: a mail problem must
 * not turn a saved application into an error for the job seeker. Already-sent ones are skipped,
 * so retrying never emails twice.
 */
export async function deliver(
  status: EmailStatusValue,
  email: Email | null,
  mailer: Mailer,
): Promise<{ emailStatus: EmailStatusValue; emailError?: string; emailedAt?: Date } | null> {
  if (status === "SENT") return null;
  if (!email) return { emailStatus: "NO_ADDRESS" };
  if (!mailer.configured) return { emailStatus: "NOT_CONFIGURED" };
  try {
    await mailer.send(email);
    return { emailStatus: "SENT", emailedAt: new Date() };
  } catch (e) {
    return { emailStatus: "FAILED", emailError: e instanceof Error ? e.message.slice(0, 500) : "Unknown error" };
  }
}
