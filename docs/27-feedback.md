# 27. Feedback, complaints and problem reports

As built on 2026-12-07. Visitors send an idea, a complaint, a problem report or a question about a
payment from the Feedback page (`/en/feedback`, `/si/feedback`), with up to 3 screenshots or photos.
The owner gets each one as a row in a Google Sheet and an email, with the pictures in Google Drive.

## How a message travels

```
Feedback page (browser)
  type from a dropdown, message, optional email, up to 3 pictures
  pictures made smaller here (at most 1600 px, about 700 KB, JPEG)
        |
        |  POST /api/v1/feedback   (through the site's /api forward, as JSON)
        v
Backend  app/api/feedback.py
  checks the fields, the hidden robot field and the hourly limit (5 per network)
  checks each picture is really a PNG, JPEG or WebP, and draws it again as a new JPEG
  (this drops hidden details such as GPS position)
  keeps the text in sidera.feedback (Supabase)            <- the lasting copy
  answers the browser at once
        |
        |  in the background: POST to the Sheet's Apps Script web app, with the secret
        v
Google Apps Script  docs/27-feedback-sheet.gs
  saves the pictures in a private Drive folder
  adds a row to the "Feedback" tab, with links to the pictures
  emails the owner, pictures attached, Reply-To set to the sender's email
```

If the Sheet cannot be reached, the backend tries once more, then logs a warning. The text is still
in Supabase with `sent_at` empty; the pictures of that message are lost. If no Sheet is set up
(local runs, or before the owner sets it up), messages are kept in the database only.

## Where things are

| Part | File |
|---|---|
| Page and form | `frontend/app/[lang]/feedback/page.tsx`, `frontend/components/feedback/` |
| Picture shrinking and sending | `frontend/lib/feedback.ts` |
| Text, English and Sinhala | `feedback` in `frontend/messages/en.json` and `si.json`; also `footer.feedback`, `legal.feedback*`, `buy.reportProblem`, `allTools.aboutFeedback` and the privacy section "Feedback you send" |
| Links to the page | Footer, the Tools page ("About Sidera"), the privacy and terms pages, and the payment result page (`?kind=payment` chooses "A payment or an order") |
| Endpoint | `backend/app/api/feedback.py` |
| Picture checks | `backend/app/feedback/images.py` |
| Hand-over to the Sheet | `backend/app/feedback/sheet.py` |
| Database | `backend/app/store/feedback.py`, `supabase/migrations/20261208153537_feedback.sql` |
| The Sheet's script | `docs/27-feedback-sheet.gs` |
| Tests | `backend/tests/test_api_feedback.py`, `frontend/tests/unit/feedback.test.ts`, `frontend/tests/e2e/feedback.spec.ts` |

## Limits

| What | Limit | Where |
|---|---|---|
| Kinds | idea, complaint, problem, payment, other | database check, backend, frontend |
| Message | 1 to 4000 characters | all three |
| Email | optional, up to 254 characters | backend, database |
| Pictures | up to 3; PNG, JPEG or WebP; at most 1 MB each as sent, 40 megapixels | backend (`images.py`) |
| Messages | 5 an hour from one network | `ASTRONOMIA_FEEDBACK_PER_HOUR` |
| Kept | 12 months, or until the account is deleted | pg_cron job `sidera-delete-old-feedback`, and the script's `cleanUp` |

The whole request stays near 3 MB at most, under the 4.5 MB Vercel allows a request and the
10 MB the site's proxy buffers.

## Setting it up (owner, about 15 minutes)

Use a Google account kept for the site, not a personal one, so the Sheet can be handed over.

1. **Apply the migration.** Apply `supabase/migrations/20261208153537_feedback.sql` to staging,
   then production, before deploying the backend (see `supabase/README.md`). Check the job is
   listed: `select jobname from cron.job;`
2. **Make the Drive folder.** In Google Drive, make a folder such as "Sidera feedback pictures".
   Do not share it. Copy its id: the part of its address after `/folders/`.
3. **Make the Sheet.** Make a new Google Sheet, such as "Sidera feedback".
4. **Add the script.** In the Sheet: Extensions, Apps Script. Delete what is there, paste all of
   `docs/27-feedback-sheet.gs`, and save.
5. **Set the script properties.** Project Settings (the cog), Script properties, add:
   - `SECRET`: a long random value. For example, run
     `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
   - `FOLDER_ID`: the folder id from step 2.
   - `NOTIFY_EMAIL` (optional): where emails go. Default: the account that deploys the script.
   - `NOTIFY_KINDS` (optional): which kinds are emailed, such as `complaint,payment,problem`.
     Default: all.
6. **Run `setUp` once.** In the editor, choose `setUp` and Run. Google asks to allow the script to
   use Sheets, Drive and Gmail; allow it. This makes the "Feedback" tab and the daily clean up.
7. **Deploy.** Deploy, New deployment, type Web app. Execute as: **Me**. Who has access:
   **Anyone** (the backend has no Google account; the secret is what keeps others out). Copy the
   web app address, which ends in `/exec`.
8. **Tell the backend.** In Render, on `astronomia-api`, set
   `ASTRONOMIA_FEEDBACK_SHEET_URL` to the `/exec` address and `ASTRONOMIA_FEEDBACK_SHEET_SECRET`
   to the same secret as step 5. Render restarts the backend.
9. **Try it.** Send a message with a screenshot from `/en/feedback`. Within a few seconds a row
   appears, the picture is in the folder and the email arrives. In Supabase,
   `select id, kind, sent_at from sidera.feedback order by created_at desc limit 5;` shows it with
   `sent_at` filled in.

After changing the script, deploy again with Deploy, Manage deployments, edit, Version: New
version. The `/exec` address stays the same.

## Reading and answering

- **Sheet:** filter by Kind and Status; change Status to `seen` or `done`, add Notes.
- **Email:** press Reply to answer the sender directly when they left an email.
- **Account:** when the sender was signed in, Account holds their id. Their orders:
  `select * from sidera.orders where user_id = '<account>';`
- **Messages the Sheet missed:** `select * from sidera.feedback where sent_at is null;`
- Status and notes in Supabase (`status`, `note`) are separate from the Sheet's; use either.

## Privacy

The privacy page has a section "Feedback you send", and "Who runs the site" names Google Sheets,
Drive and Gmail. The form asks people to hide card numbers and birth details in screenshots. Only
the path of the page they came from is kept, never its query (a match's details can be there), and
a share page's code is hidden. The network address is kept only as a keyed hash, for the hourly
limit. Deleting an account deletes its feedback in Supabase; rows already in the Sheet stay until
the 12 months pass, so delete them by hand if asked.

## Known gaps

- Pictures of a message the Sheet did not take are not kept anywhere.
- A Gmail account can send about 100 emails a day from a script. More than that, and the rows are
  still added but the emails stop until the next day.
- The Sinhala text is new and needs the Sinhala reviewer, like the rest of the privacy page.
