import type { ReactNode } from "react";

import type { ChapterId } from "@/lib/assistant/explain";

/**
 * The small line icon on each life topic chip. One colour (the chip's own text colour), so it
 * follows the hover and selected states and both themes. Decorative: the label says the same.
 */
const PATHS: Partial<Record<ChapterId, ReactNode>> = {
  // Sun rising over a horizon: your nature.
  "chart.nature": (
    <>
      <path d="M3 15h14M5.5 15a4.5 4.5 0 0 1 9 0" />
      <path d="M10 4v2.5M3.6 8.1l1.7 1.7M16.4 8.1l-1.7 1.7" />
    </>
  ),
  // Briefcase: work and money.
  "chart.work": (
    <>
      <rect x="2.5" y="6.5" width="15" height="10" rx="2" />
      <path d="M7.5 6.5V5a1.5 1.5 0 0 1 1.5-1.5h2A1.5 1.5 0 0 1 12.5 5v1.5M2.5 11h15" />
    </>
  ),
  // Heart: love and marriage.
  "chart.love": <path d="M10 16.5S3 12.2 3 7.8A3.8 3.8 0 0 1 10 6a3.8 3.8 0 0 1 7 1.8c0 4.4-7 8.7-7 8.7Z" />,
  // House: family and home.
  "chart.family": (
    <>
      <path d="M3 9.5 10 3.5l7 6M4.5 8.5v8h11v-8" />
      <path d="M8.5 16.5v-4.5h3v4.5" />
    </>
  ),
  // Open book: studies.
  "chart.studies": (
    <>
      <path d="M10 5.5C8.5 4.3 6 4 3 4.3v10.4c3-.3 5.5 0 7 1.2 1.5-1.2 4-1.5 7-1.2V4.3C14 4 11.5 4.3 10 5.5Z" />
      <path d="M10 5.5v10.4" />
    </>
  ),
  // Paper plane: travel and going abroad.
  "chart.abroad": <path d="M17 3 3 8.5l5 2 2 5L17 3ZM8 10.5 17 3" />,
  // Two people side by side: the two of you.
  "match.people": (
    <>
      <circle cx="7" cy="6.5" r="2.5" />
      <circle cx="13.5" cy="7.5" r="2" />
      <path d="M2.5 16.5c0-2.8 2-4.6 4.5-4.6s4.5 1.8 4.5 4.6M11.6 12.1a4 4 0 0 1 1.9-.5c2.2 0 4 1.6 4 4.4" />
    </>
  ),
  // Two rings linked: love and understanding.
  "match.bond": (
    <>
      <circle cx="7.5" cy="11" r="4.5" />
      <circle cx="12.5" cy="11" r="4.5" />
      <path d="M8.5 3.5 10 5l1.5-1.5" />
    </>
  ),
  // A grown-up and a child: family and children.
  "match.family": (
    <>
      <circle cx="7" cy="5.5" r="2" />
      <circle cx="13.5" cy="9" r="1.6" />
      <path d="M3.5 16.5V13a3.5 3.5 0 0 1 7 0v3.5M11 16.5v-2a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  // A house with a coin inside: money and home.
  "match.home": (
    <>
      <path d="M3 9.5 10 3.5l7 6M4.5 8.5v8h11v-8" />
      <circle cx="10" cy="12.5" r="2" />
    </>
  ),
  // A leaf: wellbeing together.
  "match.wellbeing": (
    <>
      <path d="M4 16c0-7 5-11.5 12-12 0 7-4.5 12-12 12Z" />
      <path d="M4 16l6.5-6.5" />
    </>
  ),
  // An hourglass: the years ahead.
  "match.years": <path d="M5.5 3h9M5.5 17h9M6.5 3c0 4 7 4 7 7s-7 3-7 7M13.5 3c0 4-7 4-7 7s7 3 7 7" />,
};

export function TopicIcon({ id, className }: { id: ChapterId; className?: string }) {
  const paths = PATHS[id];
  if (!paths) return null;
  return (
    <svg
      className={className}
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths}
    </svg>
  );
}
