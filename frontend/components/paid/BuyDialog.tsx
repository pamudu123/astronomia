"use client";

import { type ReactNode, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";

import { type Payment, type PaymentResult, testPaymentPath, waitForPayment } from "@/lib/buy";
import type { Access } from "@/lib/entitlements";
import { fill } from "@/lib/hadahan";
import type { Locale } from "@/lib/i18n";

import styles from "./BuyDialog.module.css";
import buy from "./Buy.module.css";
import { Checkout, Tick, reportName } from "./BuyApp";
import { BuyTextContext, CheckFailed, PaidText, useReportAccess } from "./ReportAccess";
import { SaveWithGoogle } from "./SaveWithGoogle";
import { TestPaymentPanel } from "./TestPaymentApp";

type Step =
  | { kind: "order" }
  | { kind: "pay"; payment: Payment }
  | { kind: "checking"; id: string }
  | { kind: "slow"; id: string }
  | { kind: "unpaid"; status: "failed" | "cancelled" }
  /** Paid for. `access` is the server's answer, given to the page as the dialog closes. */
  | { kind: "done"; access: Access; saved: boolean };

/**
 * Buying the full report without leaving it (docs/23): the order, a code, the payment and the
 * result, in one dialog over the report. Opened by any "Buy this report" on the page
 * (ReportAccessProvider). The server works out every amount and does every unlock; when it says
 * the report is paid for, the page behind opens up.
 */
export function BuyDialog({ lang, onClose }: { lang: Locale; onClose: () => void }) {
  const router = useRouter();
  const t = useContext(BuyTextContext);
  const paid = useContext(PaidText);
  const { access, report, kuja, set } = useReportAccess();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [step, setStep] = useState<Step>({ kind: "order" });
  const [back] = useState(() => window.location.pathname + window.location.search);
  const basket = useMemo(() => (report ? { report, kuja, back } : null), [report, kuja, back]);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (!element.open) element.showModal();
    // The page behind stays where it is while the dialog is open.
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);

  // Each step is announced by its heading, which takes the focus as the step changes.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step.kind]);

  const checkingId = step.kind === "checking" ? step.id : null;
  useEffect(() => {
    if (!checkingId || !report) return;
    let current = true;
    const show = (result: PaymentResult) => {
      if (!current) return;
      if (result.kind === "unlocked") setStep({ kind: "done", access: result.access, saved: !!result.savedId });
      else if (result.kind === "paid") setStep({ kind: "slow", id: checkingId });
      else if (result.kind === "unpaid") setStep(result);
      else setStep({ kind: "slow", id: checkingId });
    };
    waitForPayment(checkingId, report, () => current).then(show, () => show({ kind: "slow" }));
    return () => {
      current = false;
    };
  }, [checkingId, report]);

  const close = useCallback(() => dialog.current?.close(), []);
  const closed = () => {
    // The page opens up at once, without asking the server again.
    if (step.kind === "done" && step.access) set(step.access);
    onClose();
  };

  if (!t || !paid || !basket) return null;
  const ready = access.state === "ready" ? access.access : null;
  // Also when the report was paid for somewhere else while this was open.
  const done = step.kind === "done" || ready?.paid === true;
  const account = (step.kind === "done" && step.access ? step.access : ready)?.account ?? null;

  let title = t.title;
  let body: ReactNode;
  if (done) {
    const saved = step.kind === "done" ? step.saved : undefined;
    title = t.doneTitle;
    body = (
      <div className={styles.result} data-buy-done>
        <span className={buy.tick}>
          <Tick />
        </span>
        <p className="soft">{fill(saved === false ? t.unsaved : saved ? t.doneHere : t.alreadyOpen, { report: reportName(basket.report, t) })}</p>
        <button type="button" className={`btn btn-primary lift ${buy.main}`} onClick={close} data-open-report>
          {t.readNow}
        </button>
        {saved === false ? null : account === "google" ? (
          saved && <p className="soft">{t.inGoogle}</p>
        ) : (
          <SaveWithGoogle lang={lang} next={back}>
            <button type="button" className={buy.linkButton} onClick={close} data-skip>
              {t.skip}
            </button>
          </SaveWithGoogle>
        )}
      </div>
    );
  } else if (access.state === "failed") {
    body = <CheckFailed text={t.checkFailed} buy={false} badge={false} />;
  } else if (!ready) {
    body = (
      <p role="status" className="soft">
        {t.loading}
      </p>
    );
  } else if (!ready.paid_reports) {
    body = (
      <div className={styles.result} data-buy-open>
        <p>{t.allOpen}</p>
        <button type="button" className={`btn btn-primary lift ${buy.main}`} onClick={close}>
          {t.readNow}
        </button>
      </div>
    );
  } else if (step.kind === "pay") {
    title = t.test.title;
    const { payment } = step;
    body = (
      <TestPaymentPanel
        flat
        lang={lang}
        t={t}
        payment={payment}
        report={basket.report}
        onOwnPage={() => {
          // As a provider's own page: away from the report, and back through /buy/done.
          close();
          router.push(testPaymentPath(lang, payment.id));
        }}
        onEnded={(id, outcome) =>
          // Cancelled by the buyer: back to the order. Anything else is for the server to say.
          setStep(outcome === "cancelled" ? { kind: "unpaid", status: "cancelled" } : { kind: "checking", id })
        }
      />
    );
  } else if (step.kind === "checking") {
    title = t.waitingTitle;
    body = (
      <p role="status" className="soft" data-payment="waiting">
        {t.waiting}
      </p>
    );
  } else if (step.kind === "slow") {
    title = t.waitingTitle;
    const { id } = step;
    body = (
      <div className={styles.result} data-payment="slow">
        <p role="alert">{t.slow}</p>
        <button type="button" className={`btn btn-primary lift ${buy.main}`} onClick={() => setStep({ kind: "checking", id })}>
          {t.checkAgain}
        </button>
      </div>
    );
  } else if (step.kind === "unpaid") {
    title = step.status === "failed" ? t.failedTitle : t.cancelledTitle;
    body = (
      <div className={styles.result} data-payment={step.status}>
        <p role="alert">{step.status === "failed" ? t.failedHere : t.cancelledHere}</p>
        <button type="button" className={`btn btn-primary lift ${buy.main}`} onClick={() => setStep({ kind: "order" })} data-try-again>
          {t.tryAgain}
        </button>
        <button type="button" className={buy.linkButton} onClick={close}>
          {t.notNow}
        </button>
      </div>
    );
  }
  // The order stays in the page through a payment, hidden, so its code is still there on "Try again".
  const selling = !done && ready?.paid_reports === true;
  const order = selling && (
    <div hidden={step.kind !== "order"}>
      <Checkout
        flat
        lang={lang}
        t={t}
        paid={paid}
        basket={basket}
        access={ready}
        onUnlocked={(next, savedId) => setStep({ kind: "done", access: next, saved: !!savedId })}
        onPayment={(payment) => setStep({ kind: "pay", payment })}
      />
    </div>
  );

  return createPortal(
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={closed}
      onClick={(event) => {
        // A press outside the box closes it, but never in the middle of a payment.
        if (event.target === dialog.current && (step.kind === "order" || done)) close();
      }}
      data-buy-dialog={done ? "done" : step.kind}
    >
      <div className={styles.head}>
        <h2 id={titleId} ref={heading} tabIndex={-1} className={`display ${styles.title}`}>
          {title}
        </h2>
        <button type="button" className={styles.close} aria-label={t.close} onClick={close}>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 4l10 10M14 4L4 14" />
          </svg>
        </button>
      </div>
      {body}
      {order}
    </dialog>,
    document.body,
  );
}
