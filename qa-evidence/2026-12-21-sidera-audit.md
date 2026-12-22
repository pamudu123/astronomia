# Sidera review · 21 December 2026

## Summary

First pass, recorded before fixes on `codex/sidera-audit-2026-12-21`. I used the tip of remote main, `65bc7ea`, Sri Lankan local dates and artificial examples. All account and payment work used local test stores and stand-ins. A calculation matching published arithmetic does not establish that a prediction is true.

The biggest risks were an old guest session able to move a linked account's paid reports, birth details recoverable from a hidden share, and unearned claims of professional approval. An impressive match total could obscure a failed essential check.

## Findings recorded before editing the application

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P01 | Critical | After linking, the earlier guest could read the paid report and merge it into a different account. The original then got 404 and the other account got 200. The test admin received a deletion request. A separate user without that session got 404. | Fix the account check everywhere and protect the merge itself. |
| P02 | Critical | A hidden chart share still included precise angles and period timestamps. The synthetic birth instant could be inferred within nine seconds. | Withhold precision when hidden, including existing links. Explain what can still be inferred. |
| P03 | Critical | A chart dated 2017 could be saved and shared with no guardian check. The ordinary reading also offered AI. | Make child protection consistent with the published limits. Leave broader policy to the owner. |
| C01 | Critical | The change in `2cccb7f` asserted practitioner approval without a review record. The rule files, response flags, reading text and documentation disagree with the actual review status. | Restore provisional language in both languages and across outputs. |
| P04 | High | The local SQLite store returned paid access after deleting the account and presenting the same token again. | Match PostgreSQL ownership semantics. Keep sales records. |
| P05 | High | With paid reports enabled a free hadahan response gave all seven Kuja conditions. Wedding and personal year requests lacked the account header used for the paid check. | Exercise the boundary directly and fix delivery of the existing entitlements. |
| P06 | High | A paid explanation request carries browser-supplied facts separately from the report identity. A kept chapter can outlive the page. | Verify with altered facts and controlled input, then bind the reading to the right report. |
| R01 | High | The star directory groups quarters by sign. Its scores disagree with detail on 144 ordered pairs in each role. One row advertises 14 when the same quarter gets 12. | Show the actual quarter and any essential exception. Keep individual scores. |
| R02 | High | Adjacent calendar spans were apart or overlapping on 125 comparisons across the sample. 121 transitions missed the first minute of the new value. Exact quarter calculations also differed at 16 edges. | Use one boundary convention and version changed rules. |
| R03 | High | Eight day plan windows crossed Rahu in 45 sample days. In 61 windows the rising sign at the end did not match. A selected January window reported one yoga across a change. | Bound the windows to the relevant minutes. Check related searches. |
| R04 | Medium | On 19 April 1995 at 06:00 in Kandy, a quarter-only change was called stable. A rising-sign warning can hide a simultaneous Moon change. | Reproduce at real boundaries. Keep timing uncertainty visible on both charts and matches. |
| B01 | Medium | Very large place ids and a forecast near the end of year 9999 returned 500. A clock time with its own offset was accepted as local time. | Check limits before conversion and use consistent errors. |
| B02 | Medium | A simulated incomplete 200 response to the chat allowance check replaced the whole page with a reload screen. | Keep the page usable. Check timeouts and retries. |
| U01 | High | Several actions precede the answer on a phone. 1,410 of 10,000 full examples scored over half despite a failed essential check, some as high as 19. A quick match silently loses up to three points. | Lead with the essentials, give the denominator and explain exceptions and unchecked items. |
| U02 | Medium | Birth details and controls precede the chart. Terms, Mars reductions, timing and interpretation are hard to separate. Life-road weights are editorial. | Put the answer, meaning and next step first, then detail. |
| U03 | Medium | The closed chat panel contains focusable controls. The launcher covers parts of the drawing, and closed reading prompts point to absent elements. Phone tables lack keyboard access. | Repair focus, targets, overlap and reading order. |
| U04 | Low | Some small gold, coral and muted text falls below 4.5 to 1 in light mode. | Use existing colours with adequate contrast and check dark mode. |
| U05 | Medium | The checkout advertises roughly 25 pages. One paid report had eight without readings and 24 with sample text, and a full match reached 35. The short last page is an illustrated back cover. | Check claims about what is included. Keep the cover. |
| K01 | Critical | The Rajju direction exception alone removes the last essential failure in 672 sampled full matches. Published traditions differ on whether it clears the concern. | Keep for owner. Explain its effect prominently. |
| K02 | High | 9,891 full matches out of 10,000 score above half. The denominator, full points for medium and exceptions, and essential set are deliberate. | Keep for owner. Give the score context. |
| K03 | High | In 1,901 charts only rising-sign reasons reduced a result also counted from the Moon or Venus. | Keep the rule pending evidence for applying the conditions independently. |
| K04 | Medium | Sources differ or are missing for several star tables, weekdays, letter choices, wedding rules and forecast interpretations. | Record each difference and a practical decision. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B03 | High | The deletion screen says nothing is kept. The same page warns that separate links survive. A test purchase also leaves a sales record. | Say what was removed and what can remain. Do not erase anything. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B04 | High | Kandy 19 April 1995 at 23:55 shows Jyeshtha above the form and Mula in the actual preview. The decoration uses a rough orbit at Colombo noon even after the precise birth is known. | Keep the phase illustration and use only the preview's star. |
| B05 | Medium | While the second lookup is pending, a change from 19 April 1995 to 19 August 1996 keeps UTC+05:30 under the Kandy form. It should be UTC+06:30. | Bind the displayed offset and star to the current inputs and handle a slow response. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P07 | High | A full report still says it is paid and shows its extra sections after a session change and a failed check. Both browser sizes failed the retry test. | Drop the previous answer on failure, guard late responses and offer the existing retry. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B06 | High | Selecting a different wedding date still returns the first kept timing chapter. The selected three-year window had changed. The route test returned the old text. | Treat this date-dependent chapter like the wedding search. Rebuild the timing for the selected date and keep other chapters unchanged. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P08 | High | If the buyer leaves before the notice arrives, a saved free copy still expires even after payment. No saved copy is created for a new report. A cleared tab cannot get back to the exact report. | Tie recovery to the existing account and exact payment. Explain the save before approval and promote the saved result on confirmation, even for delayed notices. |
| B07 | High | The coupon dialog promises “My reports” and Google storage when the backend answers with no saved copy. A lookup after a changed basket relies on the most recent report in that tab. | Carry the actual saved ID or say that saving failed. Verify the returned order before opening anything. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R05 | High | A year of synthetic dates in Colombo found seven wedding and one first-letters windows with changing yoga or karana. Six endpoints had an occupied eighth house despite the day-plan filter. The 14 April arrival uses the Sun's position at noon after it has changed sign. | Check the sky at the event, split on every fact shown and preserve old versions. |
| R06 | Medium | At 9 of the 108 exact boundaries even the chart puts the first angle of a new quarter in the previous one. The wedding calculation also disagrees with the chart on 16 edges. | Use a single set of representable boundaries in all three calculations. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R07 | High | Colombo 29 April 2037 has an afternoon engagement window after a combustion period ends. The sunrise check rejects the entire day. On 13 March 2041 it admits minutes after combustion begins. A separate result on 29 March 2025 ends four minutes before sunset while all its conditions hold. | Test both sides of the change and include all eligible minutes up to sunset. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B08 | Medium | Two birth times in the same minute, 14:35:00 and 14:35:59, produce the same comparison key. Saved chart text and PDF formatting discard the entered seconds even though the chart uses them. | Preserve supplied precision in comparisons and reports. Keep ordinary times as hours and minutes. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R08 | High | 101 of 160 search windows include a wrong start minute. Ten star-span endpoint checks failed. The finder missed five of 144 short high-latitude examples even with both diagrams. | Grade exact whole minutes, end at the first excluded minute and use the same measurements for the stars. |
| B09 | High | A simulated time limit expired within one continuous three-day search. The response still said it had finished. With no planet filter, a single run can cover the entire table. | Observe the limit inside the run and keep the star filter ahead of the cap. |
| B10 | High | A Colombo window from 23:51 on 24 May 1996 to 02:38 on 25 May gives 00:44 for the middle. That time did not exist. The midpoint is 01:44. | Convert the actual midpoint using the time zone that applies at that instant. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P09 | Critical | After a Google sign-out in a second tab, a list or saved detail stayed visible, including its name. Both sizes reproduced it with the test sign-in provider. | Remove the previous account's view on identity changes, discard late replies and recheck access. |
| B11 | High | An incomplete successful response from the access check crashes the saved reading in both browsers. | Verify permissions and price data before display. Keep free results and retry available. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B12 | High | A delayed refusal of an old sign-in signs out a new user and retries a save. Refused deletion looks successful. Local and global sign-out both discard an error returned by the provider. Four tests failed. | Check which token was refused. Do not retry on a different account or announce a failed change. |
| B13 | High | Simulating a 503 while opening a saved report gives “This report is not here” with no retry. | Reserve “gone” for an absent or inaccessible report. Provide a retry on service failure. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P09 continued | Critical | A deleted report stayed open in another tab. After switching accounts, Astro still showed the earlier private question, answer and chart. | Invalidate saved views and start a fresh chat on account change. Preserve an ordinary sign-in refresh. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B11 continued | High | A simulated 200 price reply with the switch missing, null or zero opens an AI chapter on a share. The browser accepts invalid or contradictory access, including a string in place of the feature list. | Require an explicit switch and validate the same report permissions before use in both places. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B14 | Medium | Opening chat twice while the first reply is held changed the display from one question left back to three. | Apply only the latest status for the active report and limit the waiting time. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B15 | Medium | Saving a chart for the bride and only the groom’s star labels a partial match as full. Swapping their input types labels it quick. The API returns no Mars result either way. | Use both input types for the label on new and previously saved reports. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B16 | Medium | On 1 June 2027 a saved chart from November 2026 still labels the Sun and Jupiter combination as “Now”. Jupiter ended on 18 February. With an empty current list the timeline promises a highlighted period that does not exist. Both sizes failed. | Describe the period at calculation. Label a dated snapshot for Astro too. Explain the empty case without moving anyone’s dates. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| U05 continued | High | Even with AI switched off, all four checkout tests advertise an AI reading and Explain buttons. The same promise appears in the full report card, the PDF choice and the locked Mars explanation. With AI on, “about” gives no basis for the page estimate. | Show actual availability throughout the buying flow. Give an illustrative length only when readings are available. Keep prices and access unchanged. |
| U03 continued | Medium | On the saved Sinhala chart at 390 pixels the Share button paints over the fixed bottom navigation when the PDF choices are open. | Check the stacking order while scrolling, keyboard access and the phone menu. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| U03 continued | Medium | An open Astro panel cuts the Sinhala name of the kendara search after part of the last word. Both widths also show the clipped text measurement. | Let the name wrap in the header. |
| U04 continued | Low | On light cream, gold and coral text measure 4.36 and 4.33 to 1. The feedback count measures 3.53 to 1. Road and chat labels mix with the background. | Use the darker end of the existing colours and increase opacity. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R09 | Medium | Ashwini 1 and Krittika 2 soften Gana and Rashi. Their Mars and Venus are neutral in the marriage and Astro tables. The explanation and AI notes call them friends. They also attribute unverified exceptions to tradition in general. | Describe the non-enemy test and identify the exceptions as Sidera’s choices. Keep the points and original saved decisions. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R09 continued | Medium | Astro’s match and comparison instructions say all twenty tests use only stars and Moon signs. The weekday and rising-sign tests need more input. The Graha guidance also treats a neutral result as friendship. | Align the instructions with the inputs and two out of four threshold. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R10 | Medium | For Tromsø at 11:50 on 21 June and 21 December 2024 the almanac returns no sunrise. Baby letters says the birth followed sunrise. The calendar weekday itself is correct. | Describe the existing midnight fallback in both languages. Keep the letters. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B17 | High | After choosing London in daily nakath a slow or failed request still shows Colombo. A 503 gives no retry once a day has been shown. Selecting London successfully and pressing Next day also restores Colombo. | Tie the answer and Astro facts to the selected date and city. Retain that choice for this tab. |
| B18 | Medium | Entering 1 January 2101 in daily nakath opens a missing page. The route validator also accepts 29 February 2027 because JavaScript moves it into March. | Use the route’s 1900–2100 limits on the form and check real dates. |
| R11 | Medium | Tromsø sunrise at 01:09 on 17 May 2024 is labelled “The Sun does not rise here” because there is no sunset. On 16 May the following day’s 00:11 sunset lacks its date. | Distinguish the missing event and show the local date of a time on another day. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B19 | High | In the city search, typing Kandy after London then immediately pressing Enter accepts the old London result. On Avurudu a delayed London search also overwrites an explicit Kandy selection. This picker is shared with birth forms. | Invalidate the old options and cancel outdated requests, including searches triggered with Enter. |
| B20 | High | At 19:30 UTC on Sunday 20 December 2026, Today's nakath for London uses Monday in Sri Lanka. | Use the date in the chosen city on Today and give the exact date. Keep a specifically chosen date fixed. |
| B21 | High | Switching Avurudu from Colombo to London with a 503 leaves the old times and no retry, as on daily nakath. | Associate the page and Astro context with the requested time zone. Keep the picker and retry reachable. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B21 continued | High | In a London browser, a confirmed Colombo selection still shows “Showing Europe/London” and London times. The default zone is indistinguishable from an explicit choice. | Give the user’s choice priority and keep the separate browser-zone option. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B17 continued | Medium | On an immediate edit the city field could lose the typed name while the page was becoming interactive. Five tests in the first run after retaining the city caught the field being replaced. Two more needed a previously unused London next-day fixture. | Prevent editing until the form can keep the value. Use the actual synthetic next-day response in the fixture. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R12 | Medium | Docs 12 says 84 quarters agree in all four tables. The recorded letters give 79 unanimous rows, one with a missing entry and 28 differences, including a 2–2 tie and three 2–1–1 splits. “Most” cannot explain all choices. | Correct the counts, explain the almanac tie-break and keep all choices and alternatives. |
| U06 | Medium | Baby letters puts the possible change of letter below additional chart facts and repeats the instructions after the form is gone. First letters leads with another tool and leaves technical labels unexplained. | Explain the quarter and ceremony terms, put the timing warning near the letter and group secondary details. |
| U07 | Medium | A kendara answer lasting over two hours says the hadahan check covers changes inside the window. That check samples up to 15 minutes either side. “Fits exactly” can imply an exact birth. | Explain the estimate, the search limits and the difference between a drawing matching and a verified time. Keep warnings visible before actions. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P10 | High | On First letters, changing a child’s date or switching input modes can carry the earlier guardian tick to different birth details. On Baby names the delayed result appeared after the consent box was cleared. | Reset the birth-detail decision on a different child or input mode. Ignore pending replies after withdrawal. A request already sent cannot be recalled. |
| B22 | High | A three-month first-letters result still shows after choosing one month. While the request is held, switching Ashwini to Revati leaves the eventual Ashwini answer in place. | Invalidate the answer and pending search when any child, range, ceremony place or consent changes. |
| B23 | Medium | An answer with no ceremony times, even when the birth is after the search, ends with a claim that each time passes all the rules. | Give advice about a supplied time only when at least one exists. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P10b | High | A guardian can untick the box during a child’s old-horoscope search and the dates still appear when the response arrives. | Discard the reply and stay on the form. |
| B24 | High | During a slow request users can type a different date for Hadahan or Baby names, or change both stars or switch modes on Match. The first submission replaces those edits. | Keep submitted fields stable until success or retry. Keep a guardian’s ability to withdraw and put a limit on the wait. |
| B25 | High | A town typed without choosing a suggestion in Wedding, First letters or Kendara submits without the place. A London entry can get times for Colombo. | Ask to select a town or clear the box. Preserve the documented default for a genuinely empty box. |
| B26 | High | Taking a ceremony out of the wedding search leaves its results attached to the new choices. | Retire the old dates and their reading when the criteria change. Preserve an unchanged search across languages. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P10c | High | The pending child-chart reply can still appear after withdrawal. A separate match confirmation remains ticked after replacing a bride’s birth date. | Discard the pending chart and ask again when a birth changes. |
| B27 | High | While the previous chart or match reloads, editing a new one can be lost to the old reply. Reproduced with an August 1996 date and an Ashwini match. | Only restore while the visitor has not started another entry. Preserve the new draft even after reload. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P10d | High | Replacing a date in either full birth form for Baby names or First letters leaves the first child’s consent ticked. | Require a fresh tick for a replacement date. Keep the first tick on initial date entry. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B28 | High | A 503 on Kendara chart names leaves “loading” and a disabled form with no retry. | Reuse the chart and match label retry, including a time limit. |
| U06b | Medium | A Colombo birth at 11:50 on 18 January 2024 has a rising-sign warning but no nearby quarter change. Baby names still directs the parent to consider a different letter. | Keep the sign warning, state what happened to the letter, and show an alternative only when the quarter actually changes. |
| U08 | Medium | Wedding dates give an end time and a string of technical labels. The end itself is outside the accepted window. | State when to begin, keep cautions visible and explain the checks under each date. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| P10e | High | Withdrawing consent while a personal year or planet-change reading loads still opens that child’s forecast. Both failed in both sizes. | Apply the same cancellation and result checks in the embedded birth forms. |
| B29 | High | If a lookup for the default Colombo location returns only Kandy, Kendara sends Kandy into the next chart even though the dates were calculated for Colombo. | Only hand over a matching place. Otherwise keep the matches visible with a way to choose a place. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R13 | High | At 02:30 on 1 January 1996 in Kandy, searching from 1996 onward misses the 01:30 birth found by searching that day. The open end uses UTC’s date to make a local midnight. | Limit an open search to the supplied instant. Preserve the earlier version and measure the difference. |
| B30 | High | A single-day miss rules out all births since 1900. The 1996 search describes 1997 as searched and calls all windows UTC+06:00, including May when the offset went from +05:30 to +06:30. | Keep the existing exclusive limit for clients. Report the last day covered separately and use the clocks on each window. |
| B31 | High | For London, 2 of 8 first-letters dates and 6 of 10 wedding dates from a February 2027 search use UTC+01:00, but the headings explicitly label all times UTC+00:00. | Show each offset in a list that spans a clock change. Continue to show one offset when all suggestions agree. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B32 | High | Choosing London in Daily nakath, then opening 14 April from the Colombo litha, shows the London times. The calendar and the selected day disagree. | Open the day for the place shown on the calendar. Keep a subsequent city choice. |
| B33 | High | 481 star-only pairs get 10 of 20 with both essentials passing, but the English summary says fewer than half. In 768 pairs with both essentials passing, Rajju counts only by exception. The short summary omits it. | Correct the summary for the existing score, including saved reports and AI. |
| B34 | High | A saved 13/20 quick match shows no failed Vedha, no Rajju exception and no count of missing checks until opened. | Include the recorded outcomes before the score, with a safe fallback for very old reports. |
| U09 | Medium | The forecast leads with three links, repeats lagna before explaining it and leaves the origin and limit of its themes below the tables. | Lead with the top theme and explain how it was chosen. |
| U10 | Medium | The home lead promises precision without defining the two choices. The month starts with four unfamiliar terms, with the provisional warning after up to 31 entries. | Explain the choices and calendar in plain words. Put provisional status first. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| B35 | High | Unbroken names within the 60-character limit pushed a second person off the A4 page in English and Sinhala. A chart heading ran beyond the edge, as did names in the paid report. | Wrap text inside the existing print layout and measure the page boundaries. |
| U11 | Medium | With the same names, the 390-pixel chart reached 1,372 pixels wide in Sinhala. The couple result reached 849 and the purchase confirmation 738. Saved cards already wrapped. | Keep all names readable at normal zoom and test the affected pages. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R14 | Medium | In 17 of 27 published change records the chart still had the old sign at the stated minute. Saturn was still in Pisces at 05:28 Colombo on 3 June 2027. With another search interval, 16 of 47 slow-planet changes in 2025–34 moved a minute. The same method put the calculated Sun in Mesha one minute early in 2022 and 2024. | For a change shown to a minute, find the first whole minute in the new sign. Keep the official Avurudu list separate. |
| R15 | High | A daily comparison of Saturn and Jupiter across 1800–2300 found 1,243 changes. The life road missed 16, including Jupiter entering and leaving Pisces in December 2082. Of 1,227 others, 151 fell on a different UTC date. | Use the same minute rule and a short enough search step for the entire supported range. Keep the existing weights and joining rules. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R16 | High | On 24 December 1965 at 17:11 UTC in Kandy the Rahu calculation gives −0.30 + 0.10. The app reads this as just above −0.20 and calls the main period mixed. The positive boundary also flips. In 1,000 artificial charts, 651 main and five sub-period labels across 603 charts differed from exact decimal arithmetic. | Apply the inclusive cutoffs in the rule file at the precision of its weights. Keep every weight and the earlier rule version. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R17 | Medium | I tested the seventh division (D7) at all 84 boundaries, immediately before and immediately after. Thirty exact boundaries and two adjacent values gave the wrong sign. At 240/7° the old division still gave Scorpio instead of Sagittarius. The D9, star and quarter checks passed. | Determine the new seventh directly from its mathematical start and keep the earlier version for comparison. |

| ID | Severity | Evidence | Disposition |
|---|---|---|---|
| R18 | High | A Rohini 1 / Shravana 2 quick match shows a firm 17/36. The second quarter of Shravana spans both sides of the 15° Makara division. Moving the Moon within that same quarter can give 18/36. Of 11,664 pairs, 383 can change total and 40 can change grade. | Show possible totals and mark the midpoint estimate before giving a grade, in both languages and in print and AI. Keep the calculation and access rules. |
| R19 | Medium | The agent says 18 through 24. The page and engine include 24.5, which occurs for 417 of the star pairs. | Spell out the upper limit in agent instructions and attribute the bands to Sidera. |

I will add any further reproduced issues here before fixing them. A discovery in this list is not a claim that a fix has passed.

## Baseline

- Backend lint, formatting, mypy and 1,318 tests passed. Six warnings concerned historical Earth rotation data. The PostgreSQL tests used a new, disposable local cluster.
- Agent lint, formatting, mypy and 134 tests passed. There were 58 serialization warnings.
- Frontend lint, types, 431 unit tests and both production builds passed. The first Playwright run with a live local API had 504 passes, ten fixture failures and four project-specific skips. The failing cases assume the server-side API is absent. With that setup, 514 passed in 8.6 minutes and the four desktop-only or phone-only exclusions ran in their intended project.
- Browser review covered 35 routes plus nine result variants at 390 × 844 and 1440 × 900 in English and Sinhala, light and dark. Separate response-state and PDF checks supplement the 352 visits.
