"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { feedbackPath } from "@/lib/feedback";
import type { Locale } from "@/lib/i18n";

/**
 * The footer's Feedback link. It names the page it was on (`?from=/en/hadahan`), so a problem
 * report says where the problem was: only the path, never the page's query or hash.
 */
export function FeedbackLink({ lang, label }: { lang: Locale; label: string }) {
  const pathname = usePathname() ?? "";
  const from = pathname && !pathname.endsWith("/feedback") ? pathname : "";
  return <Link href={feedbackPath(lang, undefined, from)}>{label}</Link>;
}
