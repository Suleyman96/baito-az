import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Chat } from "@/components/messages/Chat";
import { PanelsSkeleton } from "@/components/Skeletons";
import type { Locale } from "@/i18n/config";
import { getDictionary, getLocale, type Dictionary } from "@/i18n/dictionaries";
import { getCurrentUser } from "@/lib/auth/session";
import { getChat, getChatJobTitle } from "@/server/services/messages";
import { showMessages } from "@/server/services/shown-messages";

export async function generateMetadata(): Promise<Metadata> {
  return { title: getDictionary(await getLocale()).messages.title };
}

type Params = PageProps<"/[lang]/my/messages/[id]">["params"];

export default async function ChatPage({ params }: PageProps<"/[lang]/my/messages/[id]">) {
  const lang = await getLocale();
  const dict = getDictionary(lang);

  return (
    <Suspense fallback={<PanelsSkeleton label={dict.home.loading} />}>
      <Conversation lang={lang} dict={dict} params={params} />
    </Suspense>
  );
}

/** Drawing the page marks nothing as read: only the browser knows that someone looks at it */
async function Conversation({ lang, dict, params }: { lang: Locale; dict: Dictionary; params: Params }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/my/messages/${id}`)}`);
  const [chat, jobTitle] = await Promise.all([getChat(user, id), user.role === "ADMIN" ? null : getChatJobTitle(user, id)]);
  if (!chat.ok) notFound();
  const { partner, canSend, messages, readSeq } = chat.data;
  return (
    <Chat
      key={partner.id}
      lang={lang}
      texts={{ messages: dict.messages, report: { report: dict.report, close: dict.offers.close, required: dict.validation.required, maxChars: dict.validation.maxChars } }}
      userId={user.id}
      partner={{ id: partner.id, name: partner.name, avatarId: partner.avatarId }}
      jobTitle={jobTitle}
      canSend={canSend}
      readSeq={readSeq}
      messages={showMessages(messages, lang, dict)}
    />
  );
}
