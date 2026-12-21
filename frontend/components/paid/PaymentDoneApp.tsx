"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { type Basket, buyPath, loadBasket, paymentInAddress, waitForPayment } from "@/lib/buy";
import type { Access } from "@/lib/entitlements";
import { feedbackPath } from "@/lib/feedback";
import type { Locale } from "@/lib/i18n";

import styles from "./Buy.module.css";
import { type BuyText, Frame, Unlocked } from "./BuyApp";

type View =
  | { kind: "waiting" }
  | { kind: "slow" }
  | { kind: "gone" }
  | { kind: "unpaid"; status: "failed" | "cancelled" }
  // Paid, but this tab no longer knows the report (storage was cleared).
  | { kind: "paid"; savedId: string | null }
  | { kind: "unlocked"; basket: Basket; account: Access["account"]; savedId: string | null };

/**
 * Back from the payment. This page proves nothing: it asks the server what became of the payment,
 * waiting while the provider has not said, and shows the report as unlocked only when the server
 * says it is.
 */
export function PaymentDoneApp({ lang, t }: { lang: Locale; t: BuyText }) {
  const [view, setView] = useState<View>({ kind: "waiting" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const show = (next: View) => {
      if (current) setView(next);
    };

    async function run(): Promise<void> {
      const id = paymentInAddress(window.location.search);
      if (!id) return show({ kind: "gone" });
      const basket = loadBasket(id);
      const result = await waitForPayment(id, basket?.report ?? null, () => current);
      if (result.kind === "unlocked" && basket) {
        return show({ kind: "unlocked", basket, account: result.access.account, savedId: result.savedId });
      }
      show(result.kind === "unlocked" ? { kind: "paid", savedId: result.savedId } : result);
    }

    run().catch(() => show({ kind: "gone" }));
    return () => {
      current = false;
      // The page is kept alive behind another one: shown again, it may be for another payment.
      setView({ kind: "waiting" });
    };
  }, [attempt]);

  if (view.kind === "unlocked") {
    return <Unlocked lang={lang} t={t} basket={view.basket} account={view.account} savedId={view.savedId} />;
  }
  if (view.kind === "waiting") {
    return (
      <Frame title={t.waitingTitle}>
        <p role="status" className="soft">
          {t.waiting}
        </p>
      </Frame>
    );
  }
  if (view.kind === "paid") {
    return (
      <Frame title={t.doneTitle}>
        <section className={`rise ${styles.card}`} data-payment="paid">
          <p>{view.savedId ? t.recovered : t.paidElsewhere}</p>
          <Link href={view.savedId ? "/" + lang + "/my/" + view.savedId : "/" + lang + "/my"} className="btn btn-primary lift">
            {view.savedId ? t.openReport : t.myReports}
          </Link>
        </section>
      </Frame>
    );
  }
  const unpaid = view.kind === "unpaid";
  const text = unpaid ? (view.status === "failed" ? t.failedText : t.cancelledText) : view.kind === "slow" ? t.slow : t.paymentGone;
  return (
    <Frame title={unpaid ? (view.status === "failed" ? t.failedTitle : t.cancelledTitle) : t.waitingTitle}>
      <section className={`rise ${styles.card}`} data-payment={unpaid ? view.status : view.kind}>
        <p role="alert">{text}</p>
        <div className={styles.links}>
          {unpaid ? (
            <Link href={buyPath(lang)} className="btn btn-primary lift">
              {t.backToOrder}
            </Link>
          ) : (
            <>
              <button
                type="button"
                className={`btn btn-primary lift ${styles.primary}`}
                onClick={() => {
                  setView({ kind: "waiting" });
                  setAttempt((count) => count + 1);
                }}
              >
                {t.checkAgain}
              </button>
              <Link href={buyPath(lang)} className={styles.linkButton}>
                {t.backToOrder}
              </Link>
            </>
          )}
        </div>
        <Link href={feedbackPath(lang, "payment", `${buyPath(lang)}/done`)} className={styles.linkButton} data-report-problem>
          {t.reportProblem}
        </Link>
      </section>
    </Frame>
  );
}
