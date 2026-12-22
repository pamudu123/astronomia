"use client";

import { useEffect, useState } from "react";

import { onAccountChange } from "@/lib/account";

/** A new key discards the previous person's results, dialogs and pending callbacks. */
export function useAccountRevision(savedPage = false): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => onAccountChange(() => setRevision((n) => n + 1), savedPage, !savedPage), [savedPage]);
  return revision;
}
