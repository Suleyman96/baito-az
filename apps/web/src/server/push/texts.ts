import type { NotificationType } from "@/generated/prisma/enums";
import { defaultLocale, hasLocale, type Locale } from "@/i18n/config";
import { t } from "@/lib/format";

// Texts of push messages. They show on locked screens and pass through Expo, Apple and Google, so they name the job
// and nobody: no names, contacts, addresses or written messages. The app shows the rest after opening

type Text = { title: string; body: string };
type Texts = Record<Exclude<NotificationType, "APPLICATION_STATUS" | "NEW_OFFER">, Text> & {
  REVIEWED: Text;
  ACCEPTED: Text;
  /** Not said on a locked screen; the app shows the answer */
  REJECTED: Text;
  NEW_OFFER: Text;
  /** An offer that names no job */
  NEW_OFFER_GENERAL: Text;
  OFFER_REPLY_GENERAL: Text;
  OFFER_CANCELLED_GENERAL: Text;
  NEW_MESSAGE: Text;
};

const TEXTS: Record<Locale, Texts> = {
  az: {
    NEW_APPLICATION: { title: "Yeni müraciət", body: "«{job}» elanınıza yeni müraciət gəldi." },
    APPLICATION_WITHDRAWN: { title: "Müraciət geri götürüldü", body: "«{job}» elanınıza göndərilmiş müraciət geri götürüldü." },
    REVIEWED: { title: "Müraciətinizə baxıldı", body: "İşəgötürən «{job}» elanı üzrə müraciətinizə baxdı." },
    ACCEPTED: { title: "Müraciətiniz qəbul edildi", body: "«{job}» elanı üzrə müraciətiniz qəbul edildi." },
    REJECTED: { title: "Müraciətinizə cavab var", body: "İşəgötürən «{job}» elanı üzrə müraciətinizə cavab verdi." },
    NEW_OFFER: { title: "Yeni iş təklifi", body: "Sizə «{job}» elanı üzrə iş təklifi gəldi." },
    NEW_OFFER_GENERAL: { title: "Yeni iş təklifi", body: "İşəgötürən sizə iş təklifi göndərdi." },
    OFFER_REPLY: { title: "İş təklifinizə cavab var", body: "«{job}» elanı üzrə iş təklifinizə cavab gəldi." },
    OFFER_REPLY_GENERAL: { title: "İş təklifinizə cavab var", body: "Göndərdiyiniz iş təklifinə cavab gəldi." },
    JOB_ARCHIVED: { title: "Elan arxivə keçirildi", body: "«{job}» elanınızın müddəti bitdi. Onu yenidən aktivləşdirə bilərsiniz." },
    JOB_APPROVED: { title: "Elanınız təsdiqləndi", body: "«{job}» elanınız təsdiqləndi və saytda görünür." },
    JOB_REJECTED: { title: "Elanınız təsdiqlənmədi", body: "«{job}» elanınız təsdiqlənmədi. Ətraflı məlumat saytda, «Elanlarım» səhifəsindədir." },
    JOB_CLOSED: { title: "Elan bağlandı", body: "Müraciət etdiyiniz «{job}» elanı bağlandı." },
    OFFER_CANCELLED: { title: "Razılaşdırılmış iş ləğv edildi", body: "«{job}» elanı üzrə razılaşdırılmış iş ləğv edildi." },
    OFFER_CANCELLED_GENERAL: { title: "Razılaşdırılmış iş ləğv edildi", body: "İş təklifi üzrə razılaşdırılmış iş ləğv edildi." },
    NEW_MESSAGE: { title: "Yeni mesaj", body: "Sizə yeni mesaj yazıldı." },
    NEW_JOB: { title: "Yeni elan", body: "Seçiminizə uyğun yeni elan var: «{job}»." },
  },
  en: {
    NEW_APPLICATION: { title: "New application", body: "Someone applied for your job “{job}”." },
    APPLICATION_WITHDRAWN: { title: "Application withdrawn", body: "An application for your job “{job}” was withdrawn." },
    REVIEWED: { title: "Your application was reviewed", body: "The employer looked at your application for “{job}”." },
    ACCEPTED: { title: "Your application was accepted", body: "Your application for “{job}” was accepted." },
    REJECTED: { title: "Answer to your application", body: "The employer answered your application for “{job}”." },
    NEW_OFFER: { title: "New job offer", body: "You received an offer for the job “{job}”." },
    NEW_OFFER_GENERAL: { title: "New job offer", body: "An employer sent you a job offer." },
    OFFER_REPLY: { title: "Answer to your offer", body: "Your offer for the job “{job}” was answered." },
    OFFER_REPLY_GENERAL: { title: "Answer to your offer", body: "The job offer you sent was answered." },
    JOB_ARCHIVED: { title: "Job archived", body: "The listing period of your job “{job}” ended. You can reactivate it." },
    JOB_APPROVED: { title: "Job approved", body: "Your job “{job}” was approved and is now on the site." },
    JOB_REJECTED: { title: "Job not approved", body: "Your job “{job}” was not approved. See “My jobs” on the site." },
    JOB_CLOSED: { title: "Job closed", body: "The job “{job}” you applied for was closed." },
    OFFER_CANCELLED: { title: "The agreed work was cancelled", body: "The work agreed on for the job “{job}” was cancelled." },
    OFFER_CANCELLED_GENERAL: { title: "The agreed work was cancelled", body: "The work agreed on in a job offer was cancelled." },
    NEW_MESSAGE: { title: "New message", body: "Someone wrote to you." },
    NEW_JOB: { title: "New job", body: "A new job that matches your alert: “{job}”." },
  },
  ru: {
    NEW_APPLICATION: { title: "Новый отклик", body: "На ваше объявление «{job}» пришёл новый отклик." },
    APPLICATION_WITHDRAWN: { title: "Отклик отозван", body: "Отклик на ваше объявление «{job}» отозван." },
    REVIEWED: { title: "Ваш отклик просмотрен", body: "Работодатель просмотрел ваш отклик на объявление «{job}»." },
    ACCEPTED: { title: "Ваш отклик принят", body: "Ваш отклик на объявление «{job}» принят." },
    REJECTED: { title: "Есть ответ на ваш отклик", body: "Работодатель ответил на ваш отклик на объявление «{job}»." },
    NEW_OFFER: { title: "Новое предложение работы", body: "Вам пришло предложение по объявлению «{job}»." },
    NEW_OFFER_GENERAL: { title: "Новое предложение работы", body: "Работодатель отправил вам предложение работы." },
    OFFER_REPLY: { title: "Есть ответ на ваше предложение", body: "На ваше предложение по объявлению «{job}» пришёл ответ." },
    OFFER_REPLY_GENERAL: { title: "Есть ответ на ваше предложение", body: "На отправленное вами предложение работы пришёл ответ." },
    JOB_ARCHIVED: { title: "Объявление в архиве", body: "Срок объявления «{job}» истёк. Его можно активировать снова." },
    JOB_APPROVED: { title: "Объявление одобрено", body: "Ваше объявление «{job}» одобрено и опубликовано на сайте." },
    JOB_REJECTED: { title: "Объявление не одобрено", body: "Ваше объявление «{job}» не одобрено. Подробнее — в ваших объявлениях на сайте." },
    JOB_CLOSED: { title: "Объявление закрыто", body: "Объявление «{job}», на которое вы откликнулись, закрыто." },
    OFFER_CANCELLED: { title: "Договорённость о работе отменена", body: "Договорённость по объявлению «{job}» отменена." },
    OFFER_CANCELLED_GENERAL: { title: "Договорённость о работе отменена", body: "Договорённость по предложению работы отменена." },
    NEW_MESSAGE: { title: "Новое сообщение", body: "Вам пришло новое сообщение." },
    NEW_JOB: { title: "Новое объявление", body: "Появилось подходящее объявление: «{job}»." },
  },
  ja: {
    NEW_APPLICATION: { title: "新しい応募", body: "求人「{job}」に新しい応募がありました。" },
    APPLICATION_WITHDRAWN: { title: "応募の取り下げ", body: "求人「{job}」への応募が取り下げられました。" },
    REVIEWED: { title: "応募が確認されました", body: "雇用主が求人「{job}」への応募を確認しました。" },
    ACCEPTED: { title: "採用のお知らせ", body: "求人「{job}」への応募が採用されました。" },
    REJECTED: { title: "応募への返答", body: "求人「{job}」への応募に雇用主から返答がありました。" },
    NEW_OFFER: { title: "新しい仕事のオファー", body: "求人「{job}」のオファーが届きました。" },
    NEW_OFFER_GENERAL: { title: "新しい仕事のオファー", body: "雇用主から仕事のオファーが届きました。" },
    OFFER_REPLY: { title: "オファーへの返答", body: "求人「{job}」のオファーに返答がありました。" },
    OFFER_REPLY_GENERAL: { title: "オファーへの返答", body: "送信した仕事のオファーに返答がありました。" },
    JOB_ARCHIVED: { title: "求人の掲載終了", body: "求人「{job}」の掲載期間が終了しました。もう一度掲載できます。" },
    JOB_APPROVED: { title: "求人が承認されました", body: "求人「{job}」が承認され、サイトに掲載されました。" },
    JOB_REJECTED: { title: "求人が承認されませんでした", body: "求人「{job}」は承認されませんでした。詳しくはサイトの求人一覧をご覧ください。" },
    JOB_CLOSED: { title: "募集終了", body: "応募した求人「{job}」の募集が終了しました。" },
    OFFER_CANCELLED: { title: "決まっていた仕事がキャンセルされました", body: "求人「{job}」で決まっていた仕事がキャンセルされました。" },
    OFFER_CANCELLED_GENERAL: { title: "決まっていた仕事がキャンセルされました", body: "オファーで決まっていた仕事がキャンセルされました。" },
    NEW_MESSAGE: { title: "新しいメッセージ", body: "新しいメッセージが届きました。" },
    NEW_JOB: { title: "新しい求人", body: "条件に合う新しい求人「{job}」があります。" },
  },
};

/** Says only that there is a message: not who wrote it, and not what */
export const newMessageText = (locale: string): Text => TEXTS[hasLocale(locale) ? locale : defaultLocale].NEW_MESSAGE;

/** The text for a phone, or null when there is nothing to tell any more (the answer was taken back meanwhile). */
export function pushText(locale: string, { type, jobTitle, applicationStatus }: { type: NotificationType; jobTitle: string | null; applicationStatus?: string }): Text | null {
  const texts = TEXTS[hasLocale(locale) ? locale : defaultLocale];
  let text: Text;
  if (type === "APPLICATION_STATUS") {
    if (applicationStatus !== "REVIEWED" && applicationStatus !== "ACCEPTED" && applicationStatus !== "REJECTED") return null;
    text = texts[applicationStatus];
  } else if (jobTitle === null && (type === "NEW_OFFER" || type === "OFFER_REPLY" || type === "OFFER_CANCELLED")) text = texts[`${type}_GENERAL`];
  else text = texts[type];
  return { title: text.title, body: t(text.body, { job: jobTitle ?? "" }) };
}
