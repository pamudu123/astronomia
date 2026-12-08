import type { Metadata } from "next";
import { notFound } from "next/navigation";

import styles from "@/components/feedback/Feedback.module.css";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { hasLocale } from "@/lib/i18n";

import { getDictionary } from "../dictionaries";

export async function generateMetadata({ params }: PageProps<"/[lang]/feedback">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = (await getDictionary(lang)).feedback;
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    alternates: { canonical: `/${lang}/feedback`, languages: { si: "/si/feedback", en: "/en/feedback" } },
  };
}

/** Feedback, complaints and problem reports (docs/27). */
export default async function FeedbackPage({ params }: PageProps<"/[lang]/feedback">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = (await getDictionary(lang)).feedback;
  return (
    <main id="main" className={`container ${styles.page}`}>
      <header className={`rise ${styles.head}`}>
        <h1 className={`display ${styles.title}`}>{t.title}</h1>
        <p className="soft">{t.lead}</p>
      </header>
      <FeedbackForm lang={lang} t={t} />
    </main>
  );
}
