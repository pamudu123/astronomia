# Buying a report

Date: 2026-11-23. How a full report is bought: the invitation, the buying page, codes, payment and
the optional Google sign in. It updates `docs/18` (sections 2 and 4) and `docs/20`: where they say a
paid report needs Google sign in, this file wins.

## What the owner decided (2026-11-23)

- A locked place invites the visitor to buy that report. It never shows a bare "Part of the full report".
- The buying page takes a coupon or discount code and shows the final amount.
- If the final amount is not zero, nothing unlocks without a payment. If it is zero, it unlocks at once.
- After that, signing in with Google to save reports is offered, and is optional.
- No payment gateway is connected yet, so its behaviour is mocked.

## Buying on the report itself (2026-12-01)

The owner asked that buying needs no separate page. "Buy this report" now opens a dialog over the
report (`BuyDialog`, a sheet from the bottom on a phone). The order, the code, the payment and the
result all happen in it, and when the server says the report is paid for, the page behind opens up
where it is. A declined or cancelled payment goes back to the order with its code still applied.

The pages under `/{lang}/buy` stay: a real provider sends the buyer away and back to
`/{lang}/buy/done`, and they share their parts with the dialog (`Checkout`, `TestPaymentPanel`,
`waitForPayment`). Nothing on the site links to `/{lang}/buy` any more.

Checked on 2026-12-01 against a real backend with paid reports on, in a browser: a free code
(`pamudu`, also typed as `PAM udu`), a wrong code, a 50% code with the mock payment approved,
declined and cancelled, on desktop and phone sizes.

## The flow

The steps are the same in the dialog and on the pages.

1. **Invitation** (`BuyInvite`): on every explain button, the topic chips, the full reading card and the
   Kuja dosha rules, for hadahan and porondam. It says what the report adds, its price and "Buy this
   report". A shared result has nothing to buy, and says to make your own.
2. **The order** (the dialog; `/{lang}/buy` is the same as a page): the report, what is in it, the price, a code with Apply and Remove,
   the discount and the amount to pay. The report travels in this tab's storage, never in the address.
3. **Amount 0:** "Unlock the report" (`POST /v1/reports/unlock`).
   **Amount above 0:** "Pay LKR 640" starts a payment (`POST /v1/checkout`). With no provider, there is no
   pay button: the page says the report stays locked.
4. **Payment:** the mock provider's choices, in the dialog (as a page: `/{lang}/buy/test-payment`, then
   `/{lang}/buy/done`). Either way the server is asked what became of it. Opening the done page by hand
   proves nothing.
5. **Unlocked:** read the report where it is, or sign in with Google to save it. Skipping keeps it on this
   browser.

## Who owns a bought report

The account that bought it. A browser with no account becomes a Supabase guest when it unlocks or pays,
with nothing asked, exactly as the first Save does. Then:

| What happens | Result |
|---|---|
| Nothing | The report stays unlocked on this browser, for as long as its data is kept |
| The guest signs in with a new Google account | Same account id, so everything stays |
| The guest's Google account already exists | Orders, payments, AI chapters, chat use and saved reports move into it (`POST /v1/me/merge-guest`) |
| Both had paid for the same report | The Google account keeps its own order |

The daily clean up never deletes a guest with an order.

## Codes

- Codes are rows in the database, added with `backend/scripts/coupons.py`. None is in the website or the
  repository. `pamudu` (100% off) was already made on staging on 2026-11-21 (docs/20).
- **Capital letters and spaces do not matter:** `pamudu`, `PAMUDU` and `Pam udu` are the same code. People
  type on phones.
- Anyone can try a code, with no account. Wrong codes are limited to 10 an hour per account and 30 an hour
  per network address, since a new guest is easy to make. The address count is in memory, so it starts
  again when the backend restarts.
- A code's limit per account is now a limit per guest too, and one person can make several guests. The
  total limit (200 for `pamudu`) is what really bounds a free code.
- A payment on its way holds its code's use for an hour.

## Payment

| Part | Where |
|---|---|
| The list price | `backend/app/tiers/prices.py` (unchanged: LKR 800, USD 2.50) |
| Starting, settling, moving | `backend/app/store/orders.py`: `start_payment`, `settle`, `move_user` |
| Endpoints | `backend/app/api/checkout.py` |
| Providers | `backend/app/payments/`; today only `mock.py` |
| Table | `supabase/migrations/20261123184715_payments.sql` |

An order is what unlocks a report, and there are two ways to get one: a code that leaves nothing to pay,
or `settle`, called with a notice whose signature was checked. `settle` also checks the provider, the
amount and the currency against the payment as it was started. The reports, the full PDF and the AI
chapters all look at the order, through `report_access()`.

### The mock provider

It takes no money. Since 2026-12-07 it behaves like a hosted payment page and its webhook, so the whole
path a real provider will use is exercised now:

1. The buyer picks how the payment ends (approve, decline, cancel) and **how the provider tells the
   server**: at once, late (`ASTRONOMIA_MOCK_LATE_SECONDS`, 10 by default), twice, or for the wrong
   amount. `POST /v1/payments/{id}/mock` takes the choice and changes nothing: it answers 202 with the
   payment still pending.
2. The provider signs a notice with `ASTRONOMIA_MOCK_SECRET` and sends it on its own thread, apart from
   the buyer's request, to its webhook `POST /v1/payments/mock/notify`. The webhook needs no account and
   no same site check, only the `X-Mock-Signature` header. It answers 400 to anything not signed, or not
   for the payment's amount and currency, and the same notice twice makes one order.
3. The page, in the dialog or on `/{lang}/buy/done`, asks the server until the notice has arrived
   (`waitForPayment`, up to a minute). A notice for the wrong amount never counts: after a minute the page
   says it is still waiting.

In the dialog, "Open the test payment as its own page" closes the dialog and goes to
`/{lang}/buy/test-payment`, as a real provider's page does; the buyer comes back through `/{lang}/buy/done`.

| Setting | Meaning |
|---|---|
| `ASTRONOMIA_MOCK_SECRET` | The signing key, shared by every backend process. Empty: a new one each start, enough for one process |
| `ASTRONOMIA_MOCK_NOTIFY_URL` | Where the notices are sent: the **site's** address, `https://<site>/api/v1/payments/mock/notify`, so they go through the site's forward and past its staging password as a real provider's would. Empty: the backend takes its own notices without a network call |
| `ASTRONOMIA_MOCK_LATE_SECONDS` | How late a "late" notice comes |

Locally, `ASTRONOMIA_MOCK_NOTIFY_URL=http://localhost:3000/api/v1/payments/mock/notify` sends the notices
through the Next.js site as on staging. The site lets only `POST` to that one path past the staging
password (`isProviderWebhook` in `frontend/lib/staging.ts`); the backend's signature check is what
guards it.

`ASTRONOMIA_PAYMENT_PROVIDER`: `auto` (the default: mock on a developer's computer, off everywhere else),
`off`, or `mock`. Production refuses to start with `mock`. **With mock on, anyone who can open the site
can unlock any report for nothing,** so on staging it should stay behind the staging password.
Its orders have `provider = 'mock'`. To undo them all before real sales start:

```sql
update sidera.orders set status = 'void' where provider = 'mock';
```

### Connecting a real provider

1. Choose one that accepts astrology in writing (docs/15; none has yet).
2. Add its module beside `mock.py` with a `verify` that turns its signed call into a `Notice`.
3. Add its webhook in `checkout.py`, calling `_take`, as `mock_notify` does. Add its path to
   `PROVIDER_WEBHOOKS` in `frontend/lib/staging.ts`, so it skips the staging password (docs/15, 7.2).
4. Add its name to `Settings.payment_provider` and `checkout`, and send the buyer to its page instead of the
   test page (`BuyApp.tsx`, `BuyDialog.tsx`), with `/{lang}/buy/done` as the page it comes back to.
5. Then the rest of docs/15, "Before charging anything": receipts, refunds, the immediate delivery
   consent, tax and the terms.

## Before this is deployed

1. **Apply the migration `20261123184715_payments.sql` first.** The new backend checks for its table.
   The old backend keeps working with it applied. **Applied to staging on 2026-11-24** (the owner's
   OK; row level security on, no rights for the public roles, advisors show nothing new). Production still
   needs it.
2. Supabase needs anonymous sign ins and manual linking on (docs/19 says staging has both).
3. `ASTRONOMIA_PAYMENT_PROVIDER=mock` is set for staging in `render.yaml` (decided 2026-11-24). Leave it
   out of production: there, without it, only free codes unlock.
4. On staging, set `ASTRONOMIA_MOCK_NOTIFY_URL` to the staging site's webhook address in Render's
   dashboard. `ASTRONOMIA_MOCK_SECRET` is made by Render (`generateValue`).

## Known gaps

| # | Gap |
|---|---|
| 1 | Closed 21 December. While paid reports are on, plain results and shared links omit the detailed Kuja conditions. A saved report checks the current order. The page asks for the exact unlocked report at POST /v1/reports/result. The free summary, reference houses, strength and reasons stay available. Wedding and personal year requests use the same account token. |
| 2 | Closed on 21 December. The chapter writer uses the report verified by the server. See docs/20. |
| 3 | No receipt is sent. A guest has no email |
| 4 | The new Sinhala text needs the Sinhala reviewer, and the changed privacy and terms lines need the legal reviewer |
| 5 | The approval step now saves a copy under the normal free terms where space permits. A signed confirmation upgrades that exact copy, including when the tab has closed. A full free list still needs the tab until the paid copy saves. A deleted guest session cannot be recovered by a payment ID. |

### Recovery after approval

Opening the order, declining and cancelling do not save a new copy. The approval button explains the save. The site sends the current account and payment ID with the save. The server checks both the owner and the report hash. The provider receives no report data. A pending copy remains free under the same seven-day expiry and the same limit. Approval alone unlocks nothing.

A verified notice upgrades any matching, unexpired saved copy. Processing a second notice is safe. The receipt gives the current buyer the matching order and saved report IDs. Another account gets 404. A later confirmation never recreates a removed copy. The page checks the order again before using a report in this tab. A full free list still permits the purchase and the usual save after payment. If a paid copy could not be saved, the result offers a download and does not promise storage.
