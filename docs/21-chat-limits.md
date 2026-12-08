# Astro chat limits and cost controls (as built)

Date: 2026-11-22. Step 5 of the build order in `docs/18-saving-paid-and-compare.md` (section 5), plus the cost controls agreed with the owner.

**Changed 2026-12-08** (agreed with the owner): 3 free questions a week instead of 2; each paid report now comes with 20 questions of its own, counted one by one, usable only while that report is open and only to ask about it; when they are used the chat on that report closes, and the report stays open to read; what is left shows at the top of the chat panel. Before, a report added about 20 questions' worth of chat measured by cost, shared across all of an account's reports and usable on any page.

## 1. What people get

| Who | What | What they see, at the top of the chat panel |
|---|---|---|
| Everyone | 3 free questions a week per browser, counted by a cookie. The week starts at the first question and lasts 7 days. They work on every page except a paid report's own page | "3 free questions this week", "2 free questions left this week", "1 free question left this week". When all are used, the chat box is replaced by "You've used this week's 3 free questions. They come back on Sunday 29 November. A full report comes with 20 questions of its own." with **Get the full report** |
| On a paid report | Each paid report (a paid order in `sidera.orders`) comes with 20 questions of its own, counted one by one whatever the answer cost. They are kept until used and work only while that report is open (its hadahan or porondam result, or its saved copy). Astro answers only about that report there and kindly declines anything else | "18 of 20 questions left for this report". When all 20 are used, the chat box is replaced by "You've used the 20 questions that came with this report. Your full report stays here for you to read." There is no button: the chat on that report stays closed, and the free weekly questions are not used there |

- **Full readings and Explain buttons** of a paid report use none of this: they go through `/api/explain`, which these limits do not touch.
- **Free and report questions don't mix.** On a paid report the chat uses only that report's questions; everywhere else it uses only the free ones, for buyers too. Two reports have 20 each, never shared. A guest who bought a report (anonymous sign in) has its questions like any account.
- **How the chat knows the report.** The paid check (`POST /v1/reports/access`) gives the report's `order_id` to the page that owns it. The page hands it to the chat panel (`useAssistantReport`, `components/paid/ReportAccess.tsx`), which sends it with every question (`x-sidera-report` header) and every status look (`/api/chat?report=`). The backend uses the report's questions only when the signed in account owns that paid order; any other value means a free question.
- **Staying on the report.** When the backend says a question is one of a report's own, the AI service adds a note to the guide's and the follow-up writer's instructions (`agent/app/report_chat.py`). The note comes from the backend's answer, never from the page. A model may still drift now and then: this is best effort, not a hard block.
- **Typed text is never lost.** A message that is too long, or a question a limit refuses, stays in the input. The counter shows "123 / 1000" while typing; over the limit it says so and does not send.
- **Clearing cookies** gives 3 more free questions. Accepted (docs/18); the per-network limit below catches heavy use.
- **"Get the full report"** scrolls to the page's own "Get the full report" card (hadahan and porondam results, #66's flow). On other pages it opens the birth chart page, where a report can be made.
- **Questions asked before 2026-12-08** on a paid account have no report: they count against none, so every report starts with all 20.

## 2. Cost controls

All quiet until reached, and none asks people to prove they are human (no Turnstile for now).

| Control | Default | What people see |
|---|---|---|
| Burst limit | 5 messages a minute per browser or account | "That's a lot of messages at once. Please wait a minute, then send yours." |
| Per-network limit (free) | 10 free questions a week per address (IPv6: per /64) | "Many free questions have come from your network this week. More come back on [date]. A full report comes with its own chat." |
| Daily ceiling for free chat | USD 5 a day for the whole site, midnight to midnight in Sri Lanka. Answers still being written count as an average answer until their cost arrives | "Astro is very busy today, so free questions are paused until [date]. A full report comes with 20 questions of its own." A report's chat goes on |
| Hard ceiling per account | USD 1 a day per account, across all its reports' questions | "You've asked Astro a lot today. Your chat continues on [date]." |
| Message length | 1,000 characters | The counter, and "Please keep your message to 1000 characters. Your text is kept: shorten it, then send." |

Dates are shown in the reader's language on Sri Lanka's calendar ("Sunday 29 November", or the Sinhala date). All words are in `frontend/messages/en.json` and `si.json` under `assistant.limits`; the Sinhala needs the reviewer's eye.

## 3. Where the limits are enforced, and why there

```
Browser ──> Vercel /api/copilotkit ──(1) may this browser/account ask?──> Backend /v1/chat/turns
                 │                         <── question id, or refusal (reason, date)
                 └──(2) run + question id──> AI service ──(3) take question up once──> Backend .../start
                                                  │        (4) tokens and cost   ──> Backend .../usage
```

- **The backend holds the rules and every counter**, in the database (`sidera.chat_turns`, `backend/app/store/chat.py`, rules in `backend/app/tiers/chat.py`). The free AI service sleeps and forgets its memory; the database does not. A question is counted and recorded in one transaction, with the browser, network and account held (PostgreSQL advisory locks), so two messages sent at once cannot both take the last free question.
- **The website's chat route asks first** (`frontend/app/api/copilotkit/route.ts`, `frontend/lib/chatLimits.ts`). Only it knows all three things that name the asker: the browser's cookie, the network address Vercel reports (not something a browser can set), and the sign in. It computes the message length from the run itself. A refusal goes back as JSON with the reason and a date, and nothing reaches the AI service.
- **The AI service refuses any run the backend did not allow** (`agent/app/usage.py`). Every chat run and every follow-up-button run needs a question id, which it takes up with the backend: each question is answered once and gets its follow-up buttons once, within minutes. Without that it calls no model. It also refuses a message longer than the backend's limit, and measures every model call in the run (the guide, its helpers and the follow-ups) from the token usage the AI provider reports, then sends the tokens and their cost to the backend.

So **no endpoint skips the limits**: the backend's chat endpoints need the chat key, which only the website's server and the AI service hold (the site's `/api` forward never adds it); a visitor who calls the AI service directly, even with its access key, has no question id the backend issued; and a forged or reused id is refused. Enforcing only in the website would leave the AI service open; only in the AI service, it would not know the browser or the address; only in the backend, it could not see the tokens.

If the backend cannot be reached, the chat stops (fails closed) rather than running without limits. A question the AI service never took up within 2 minutes (an error on the way) is not counted.

**Stopped and failed answers** (added 2026-12-01). The AI service says with the cost how the run ended:

- `failed`: every model call failed and nothing was written. The backend gives the question back (the row is deleted), so an error at the AI provider does not use up a free question.
- `aborted`: a model call was cut off, because the person pressed stop or closed the page. The provider charges for that call but reports no tokens for it. The backend records the run's cost as at least one average answer (`ASTRONOMIA_CHAT_ANSWER_USD`), for the daily ceilings. It still uses one question.

## 4. Settings

All limits and amounts are on the server, never in the website's code.

Backend (Render, `astronomia-api`):

| Variable | Default | Meaning |
|---|---|---|
| `ASTRONOMIA_CHAT_KEY` | empty | Shared secret with the AI service and the website. Empty: the chat endpoints answer 503 and the site runs the chat without limits |
| `ASTRONOMIA_CHAT_FREE_PER_WEEK` | 3 | Free questions a week per browser |
| `ASTRONOMIA_CHAT_NETWORK_PER_WEEK` | 10 | Free questions a week per network address |
| `ASTRONOMIA_CHAT_BURST_PER_MINUTE` | 5 | Messages a minute per browser or account |
| `ASTRONOMIA_CHAT_MAX_LENGTH` | 1000 | Longest message, in characters |
| `ASTRONOMIA_CHAT_FREE_DAILY_USD` | 5.0 | What the site's free chat may cost in a day |
| `ASTRONOMIA_CHAT_REPORT_QUESTIONS` | 20 | Questions each paid report comes with, counted one by one |
| `ASTRONOMIA_CHAT_ANSWER_USD` | 0.01 | The cost of an average answer: stands in for an answer whose cost has not arrived (the daily ceiling for free chat) and for a stopped one |
| `ASTRONOMIA_CHAT_ACCOUNT_DAILY_USD` | 1.0 | The hard daily ceiling per account |
| `ASTRONOMIA_CHAT_TIME_ZONE` | Asia/Colombo | Whose midnight starts a new day |

AI service (Render, `astronomia-agent`): `ASTRONOMIA_AGENT_CHAT_KEY` (copied from the backend by `render.yaml`; required in production), and the model's prices in US dollars per million tokens, `ASTRONOMIA_AGENT_PRICE_INPUT` (default 0.10), `ASTRONOMIA_AGENT_PRICE_CACHED_INPUT` (0.01) and `ASTRONOMIA_AGENT_PRICE_OUTPUT` (0.50). The defaults are gpt-6-luna's list prices as of December 2026. **Change them when the model or its prices change**, or the measured cost is off by the same factor.

Website (Vercel): `CHAT_KEY`, the same value as `ASTRONOMIA_CHAT_KEY`.

What is left on a report is worked out when it is read (the setting minus that order's questions), so changing `ASTRONOMIA_CHAT_REPORT_QUESTIONS` changes every report, past ones included. A voided order takes its questions away. Since a question is one question whatever it cost, watch the real average cost of report questions (`cost_micros / count` of paid rows): 20 of them should stay well inside what a report earns. The USD 1 daily ceiling per account caps the worst case.

## 5. Turning it on

1. Apply `supabase/migrations/20261122090500_chat_turns.sql` to the Supabase project (needs the owner's approval). After applying with MCP, rename the file to the recorded version.
2. Make one long random value. Set it as `ASTRONOMIA_CHAT_KEY` on the backend in Render (the assistant copies it on its next deploy) and as `CHAT_KEY` in Vercel. Do both together and redeploy both: between the two, the chat refuses every question.
3. Set the model's prices on the assistant.
4. Check: the chat shows "3 free questions this week"; after three questions it shows the message with the date.
5. For the 2026-12-08 change: apply `supabase/migrations/20261208152244_report_chat.sql` (adds `order_id` to `sidera.chat_turns`). Applied to staging on 2026-12-08; production still needs it. Deploy the backend after it: the new code writes that column.

To turn the limits off again, remove `CHAT_KEY` in Vercel and `ASTRONOMIA_CHAT_KEY` in Render.

## 6. What is kept (privacy)

One row per question in `sidera.chat_turns`, only numbers and ids, **never the question or the answer**:

- free questions: the random id from the browser's chat cookie, a keyed hash of the network (HMAC with the chat key, so the address cannot be recovered by trying every address), the start of that browser's week; kept 8 days, then deleted;
- a report's questions: the account and the report's order; kept while the account exists and deleted with it (Delete account, and `on delete cascade`);
- for both: when it was asked and taken up, the input, cached and output tokens, and the cost in millionths of a US dollar.

Two cookies: `sidera_chat` (httpOnly, a random id, one year) counts the free questions; `sidera_chat_turn` (httpOnly, 30 minutes, only sent to `/api/copilotkit`) ties the follow-up buttons to the question just asked.

## 7. Not built

Bot protection with a human check (Turnstile), compare, the 7-day expiry of free saves, and payments.

## 8. Free AI writing outside the chat (added 2026-12-01)

The explain buttons on the free pages (today's nakath, Avurudu, planet changes, the year ahead, old horoscopes) and the AI name search need no sign in, so they have a quiet ceiling of their own in the AI service (`agent/app/guard.py`):

| Setting | Default | Meaning |
|---|---|---|
| `ASTRONOMIA_AGENT_FREE_AI_PER_VISITOR_HOUR` | 20 | Calls one visitor may make in an hour, by the network address the website reports (IPv6: per /64) |
| `ASTRONOMIA_AGENT_FREE_AI_PER_SITE_DAY` | 1000 | Calls the whole site may make in a day |

0 turns a limit off. Past a limit the AI service answers 429 and the website passes it on. The counts are in memory and start again when the service restarts. Chapters of a paid report are not counted. `/api/explain` refuses the comparison chapter (`compare.*`): only `/api/compare` may ask for it, after its own paid check.
