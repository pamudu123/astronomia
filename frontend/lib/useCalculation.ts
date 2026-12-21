"use client";

import { useEffect, useRef, useState } from "react";

import { SEARCH_TIMEOUT_MS } from "./request";

/** Only the current submission can change this page, even if an earlier reply was already in flight. */
export function useCalculation() {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => () => active.current?.abort(), []);

  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
  }

  async function calculate<T>(
    send: (signal: AbortSignal) => Promise<T>,
    receive: (answer: T) => void,
    fail: (error: unknown) => void,
  ) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(SEARCH_TIMEOUT_MS)]);
      const answer = await send(signal);
      if (!controller.signal.aborted) receive(answer);
    } catch (error) {
      // A timeout still needs an explanation. An edit or withdrawal just discards the reply.
      if (!controller.signal.aborted) fail(error);
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(false);
      }
    }
  }

  return { busy, calculate, cancel };
}
