import type { ReactNode } from "react";

/** The page around the login, sign-up and password forms: a plain column on phones, a card on wider screens. */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-lg rounded-sheet border-line sm:my-6 sm:border sm:bg-surface sm:p-8">
      <h1 className="mb-6 text-heading sm:text-[2rem] sm:leading-tight">{title}</h1>
      {children}
    </div>
  );
}
