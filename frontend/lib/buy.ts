/**
 * Buying a full report (docs/23): which report is being bought, and paying for it.
 *
 * The buying page is told the report through this tab's storage, never the address: birth
 * details stay out of addresses, history and server logs. The prices and the amount to pay come
 * from the backend, and only the backend unlocks anything.
 */
import { accountCall, oneSaveAtATime, saveReport } from "./account";
import type { components } from "./api-types";
import { loadSession, saveSession } from "./hadahan";
import type { Access } from "./entitlements";
import type { Locale } from "./i18n";
import { fetchAccess } from "./paid";
import type { ReportRequest } from "./report";
import { ensureOk, RequestError } from "./request";
import { safeNext } from "./supabase";

export type Payment = components["schemas"]["PaymentOut"];
export type Outcome = components["schemas"]["MockResult"]["outcome"];
/** How the stand-in provider's notice reaches the server (backend/app/payments/mock.py). */
export type Delivery = NonNullable<components["schemas"]["MockResult"]["delivery"]>;
export const DELIVERIES: readonly Delivery[] = ["now", "late", "twice", "wrong_amount"];

/** The report on its way to being bought. */
export type Basket = {
  report: ReportRequest;
  /** The chart has Kuja dosha, whose rules the full report opens. */
  kuja: boolean;
  /** The page it was on, to go back to. */
  back: string;
};

const KEY = "sidera.buy";

export const buyPath = (lang: Locale) => `/${lang}/buy`;
export const testPaymentPath = (lang: Locale, id: string) => `/${lang}/buy/test-payment?payment=${id}`;
export const donePath = (lang: Locale, id: string) => `/${lang}/buy/done?payment=${id}`;

export function keepBasket(basket: Basket, paymentId?: string): void {
  saveSession(KEY, { ...basket, paymentId });
}

/** The report being bought in this tab, or null: opened by its address, or storage is off. */
export function loadBasket(paymentId?: string): Basket | null {
  const found = loadSession<Partial<Basket> & { paymentId?: string }>(KEY);
  if (paymentId && found?.paymentId && paymentId !== found.paymentId) return null;
  const kind = found?.report?.kind;
  if (!found?.report || (kind !== "hadahan" && kind !== "porondam")) return null;
  return { report: found.report, kuja: found.kuja === true, back: found.back ?? "" };
}

/** Where "Back" goes: the page the report was on, on this site. */
export function backOf(basket: Basket, lang: Locale): string {
  return basket.back ? safeNext(basket.back, lang) : `/${lang}/${basket.report.kind}`;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** The payment named in the page's address, if any. */
export function paymentInAddress(search: string): string | null {
  const id = new URLSearchParams(search).get("payment") ?? "";
  return UUID.test(id) ? id : null;
}

/**
 * Starts paying for the report, as a guest if nobody is signed in here. Unlocks nothing: the
 * backend works out the amount, and waits for the provider to say it was paid.
 */
export function startPayment(report: ReportRequest, code: string | null): Promise<Payment> {
  return oneSaveAtATime(async () => {
    const response = await ensureOk(
      await accountCall("/checkout", { method: "POST", body: { report, code }, signIn: true }),
    );
    return (await response.json()) as Payment;
  });
}

export async function getPayment(id: string): Promise<Payment> {
  const response = await ensureOk(await accountCall(`/payments/${encodeURIComponent(id)}`));
  return (await response.json()) as Payment;
}

/**
 * Ends a test payment, on the stand-in provider's page. No money is taken. The answer is still
 * pending: the provider tells the server apart, as a real one calls its webhook.
 */
export async function finishTestPayment(
  id: string, outcome: Outcome, delivery: Delivery = "now", report?: ReportRequest | null,
): Promise<Payment> {
  if (outcome === "paid") {
    // The buyer has asked to save. Keep this copy under the existing free rules
    // until the signed confirmation arrives, even if the buyer now closes the tab.
    const chosen = report ?? loadBasket(id)?.report;
    if (!chosen) throw new Error("Return to the report before approving");
    try {
      await saveReport(chosen, id);
    } catch (error) {
      // A full free list must not take a paid place. Save on confirmation instead.
      if (!(error instanceof RequestError) || error.detail !== "free_limit") throw error;
      saveSession("sidera.save-after-payment", id);
    }
  }
  const response = await ensureOk(
    await accountCall(`/payments/${encodeURIComponent(id)}/mock`, { method: "POST", body: { outcome, delivery } }),
  );
  return (await response.json()) as Payment;
}

const EVERY_MS = 2_000;
const FOR_MS = 60_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What became of a payment, as the server tells it. */
export type PaymentResult =
  /** The provider has not said yet. */
  | { kind: "slow" }
  | { kind: "unpaid"; status: "failed" | "cancelled" }
  /** Paid, but the report is not known here (this tab's storage was cleared). */
  | { kind: "paid"; savedId: string | null }
  | { kind: "unlocked"; access: Access; savedId: string | null };

/**
 * Asks the server what became of a payment, waiting up to a minute while the provider has not
 * said. Only the server's answer counts: a paid payment shows as unlocked only once the report's
 * access says so. The report is then kept in My reports as paid; if that does not work, it is
 * unlocked all the same. `alive` stops the waiting when the page has moved on.
 */
export async function waitForPayment(
  id: string,
  report: ReportRequest | null,
  alive: () => boolean = () => true,
): Promise<PaymentResult> {
  const until = Date.now() + FOR_MS;
  let payment = await getPayment(id);
  while (payment.status === "pending") {
    if (Date.now() >= until || !alive()) return { kind: "slow" };
    await wait(EVERY_MS);
    payment = await getPayment(id);
  }
  if (payment.status !== "paid") return { kind: "unpaid", status: payment.status };
  const access = report && (await fetchAccess(report));
  let savedId = payment.saved_id ?? null;
  if (!report || !access?.paid || (payment.order_id && access.order_id !== payment.order_id)) {
    return { kind: "paid", savedId };
  }
  // Older servers have no receipt ID. Otherwise an absent copy may have been
  // deliberately removed while the notice was on its way. Do not recreate it.
  if (!("saved_id" in payment) || loadSession("sidera.save-after-payment") === id) {
    savedId = await saveReport(report, id).then((saved) => saved.id, () => null);
    if (savedId) saveSession("sidera.save-after-payment", null);
  }
  return { kind: "unlocked", access, savedId };
}
