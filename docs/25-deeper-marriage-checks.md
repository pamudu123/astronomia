# Deeper marriage checks in the paid porondam report (as built)

Date: 2026-12-07. Adds checks beyond the 20 Sinhala porondam to the full (paid) match report, after comparing what other Sri Lankan sites offer.

Every new section is **paid**, and every one says it is **for reference only**: no decision should rest on it. The only free addition is a short note on customs, written as personal belief (docs/18: the site never sells or recommends remedies).

Version 2 compares the birth angle with the 84 exact starts of the D7 divisions, each rounded once. It keeps all v1 tables, scores and interpretations. A boundary belongs to the new division.

The rules are **provisional** (`marriage_v2`, `provisional: true`) until a practising astrologer confirms them. An independent review checked them against the sources and the code (`docs/26-deeper-checks-independent-verification.md`); the questions still open are in `docs/26-deeper-checks-review.md` (section 4 here summarises them).

## 1. What a full report now has

| Section | What it shows | Needs full birth details |
|---|---|---|
| At a glance | One grade per graded check: good, partly (medium), needs attention | Some rows |
| Ashtakoota (36 points) | The eight kootas, points out of each maximum, and the total | No (Moon signs only) |
| Papa samya | Each person's total of hard planets in set houses, and the comparison | Yes |
| Naga (Rahu–Ketu) dosha | Rahu or Ketu in the counted houses, any reducing condition, and the comparison | Yes |
| Lagna compatibility | The two rising signs counted from each other, and how their lords regard each other | Yes |
| Navamsha (D9) | Each person's navamsha lagna, 7th house and its ruler, Venus, Jupiter, Moon; then the pair | Yes |
| Talking and settling disagreements | Mercury and the 3rd house in each chart | Yes |
| Children (D7) | The 5th house, Jupiter, and the saptamsha lagna, 5th house and Jupiter | Yes |
| Career and moving abroad | The 9th, 10th and 12th houses in each chart | Yes |
| Dasha sandhi | Both main dasha periods changing close together in the next ten years | Yes |
| Good years to marry | Windows that suit both people in the next ten years, and each person's own | Yes |
| Your first three years | Pick a wedding date: periods, Saturn's stretches and any sandhi in the 3 years after | Yes |
| The rest of the day | Under each poruwa time found: dressing, leaving home, stepping down, leaving for and entering the new home | (wedding finder) |
| The full PDF | All of the above, then the AI reading; the buying dialog says about how many pages | |
| Customs some families follow | Free. Bodhi puja, pirith, dana: described as personal belief that varies by family, never sold | |

Seven AI chapters read the deeper checks: `match.ashtakoota`, `match.doshas`, `match.navamsha`, `match.talking`, `match.children`, `match.career`, `match.timing`. Each opens from an Explain button in its section and prints in the PDF reading. The chapter rules are in `agent/skills/explain-match/SKILL.md`: possibilities only, no verdict, no remedy, no date for an event, and the reference-only sentence once.

## 2. Where it lives

| Part | Where |
|---|---|
| Rules (every table, with its sources) | `backend/app/data/rules/marriage_v2.yaml` using the tables in `marriage_v1.yaml`, the day plan in `wedding_si_v2.yaml`, `day_plan` |
| Engine | `backend/app/engine/marriage.py`; sandhi and good years in `couple.py`; the day plan in `wedding.py` |
| Endpoints | `POST /v1/porondam/deeper` (`backend/app/api/marriage.py`, 402 without the full report); `POST /v1/wedding-nakath/day` (`api/wedding.py`) |
| Words | `marriage` and `wedding.day` in `backend/app/data/labels/{en,si}.yaml`; buttons in `frontend/messages` |
| Page | `frontend/components/porondam/DeeperChecks.tsx`, after the Kuja section; `components/wedding/DayPlan.tsx` |
| AI facts | `deeperContext` in `frontend/lib/assistant/pages.ts` |
| PDF | `backend/app/reports/deeper.py`, the `#deeper` section of `templates/porondam.html` |
| Tests | `backend/tests/test_marriage.py`, `test_api_reports.py`; `frontend/tests/unit/deeper.test.ts`, `paid.test.ts` |

The paid lock is on the server: the free `/v1/porondam` answer never carries the deeper checks.

## 3. The rules and their sources

### Ashtakoota

Checked table by table against published sources and the source code of two open astrology programs (Maitreya8, PyJHora).

- **Varna, Graha maitri, Bhakoot, Nadi:** the conventions of this scoring system, as published by onlinejyotish.com (each kootam page), drikpanchang.com (ashta-kuta tutorials), astrotalk.com/matchmaking, aaps.space.
- **Tara:** confirmed: remainders 3, 5 and 7 are bad, 1.5 points each way. Astrotalk also counts 1 as bad; most sources do not.
- **Yoni:** the 27 animals are confirmed. The 14×14 table matches aaps.space in all 196 cells. Maitreya's published table differs in two cells (horse–deer by partner order, lion–buffalo), and PyJHora gives horse–deer 1.
- **Gana:** fixed after checking. The groom's group first: Deva {6, 5, 1}, Manushya {6, 6, 0}, Rakshasa {0, 0, 6}. A Deva bride with a Rakshasa groom scores 0; a Rakshasa bride with a Deva groom 1 (onlinejyotish, Astroyogi, Maitreya8).
- **Vashya:** the groups are confirmed. Sources publish **different matrices**. The site uses onlinejyotish's (all 25 cells match, groom rows); Maitreya's differs in 10 of 25 cells.
- A star quarter can cross the 15° Vashya boundary. With only Purva Ashadha 1 or Shravana 2, either group is possible. When the scores differ, `possible_totals` lists every distinct 36-point total in ascending order. The usual total, grade and table still use the middle of the quarter. The page, PDF and Astro identify them as estimates. For example, Rohini 1 and Shravana 2 can give 17 or 18. A Moon from a fully specified birth stays fixed, even in a mixed match. This disclosure leaves all 20 Sinhala factors and all midpoint scores unchanged.
- Sidera marks scores below 18 as needing attention, 18 to under 25 as partial (including 24.5) and 25 or above as good. Drik Panchang reads the total with Bhakoot instead. No Bhakoot or Nadi exception is applied.

### Papa samya

Mars, Saturn, the Sun and Rahu, 1 point each, in the 1st, 2nd, 4th, 7th, 8th and 12th houses. Counted from the lagna in full, from the Moon at a half, from Venus at a quarter. The bride's total should be no more than the groom's.

- Sources: Prokerala's porutham report (sample: apiorigin.prokerala.com/reports/sample/porutham-tamil-en.pdf), roxyapi.com (porutham vs gun milan), blog.indianastrologysoftware.com/?p=221.
- A test repeats Prokerala's sample couple exactly: 3.75 and 6.
- "Partly" when the groom's total is more than twice the bride's (Yenbeeyes, "Dosha Samyam", saptarishisshop.com, from a differently weighted system). A bride's total of 0 is Good whatever the groom's: there is nothing to double.

### Naga dosha

Rahu or Ketu in the 1st, 2nd, 7th or 8th house from the lagna or the Moon (astroved.com, Rahu-Kethu dosham). Both people having it, or neither, is balanced.

Reduced when (neither is confirmed for this blemish):
- Rahu or Ketu is in Jupiter's sign, or 5th, 7th or 9th from Jupiter, counted inclusively from Jupiter. The Daily Mirror series ("Conjugal blemishes visible at a glance") discusses Jupiter's protection under other named blemishes.
- A node is in its strong signs: Rahu in Vrishabha, Mithuna, Kanya or Kumbha; Ketu in Vrischika or Dhanu. As the nodes are opposite, Ketu in Vrischika or Dhanu is Rahu in Vrishabha or Mithuna, so one placement can give both reasons.

### Lagna compatibility

Not one of the 20 porondam. The two lagnas are counted from each other: 6/8 needs attention, 2/12 is partly, the rest are good. Lords that are the same planet or friends raise the grade one step (thevedichoroscope.com, horoscope matching). The sentence about the counts always follows the counts (`by_count`), so a 6/8 pair raised to Partly is still described as 6/8.

### Navamsha

The navamsha lagnas are counted the same way. When the lords of the two Moons' navamsha signs are the same planet or friends, the grade rises one step (a Bhakoot exception, astrosight.ai). No source gives a grade for comparing two navamsha charts: the page says the grade borrows the lagna rule.

### Children (D7)

The saptamsha: each sign is cut into 7 parts of exactly 30°/7 (about 4°17′09″). An odd sign counts from itself, an even sign from the 7th sign. This is the standard Parashara rule.

### Dasha sandhi

Both people's main periods change within 183 whole days of each other (the absolute time between the two changes, the same whichever partner changes first). Within 365 days is shown as the milder tier. Prokerala's Kerala porutham report gives six months as the least gap and a year as the ideal; no source ties either figure to a region or a severity.

- Sources: sushmajee.com (sandhi), parasakthifamily.org (dasa porutham), astrosight.ai (dasha sandhi in matching), client-api.prokerala.com/reports/sample/porutham-kerala-en.pdf.

### Good years to marry

A period (or sub-period) of Venus, the 7th house ruler or a planet in the 7th house (onlinejyotish lesson 151; Daily Mirror, "Timing of landmark events"). For the bride only, Jupiter must also be in the 2nd, 5th, 7th, 9th or 11th sign from her Moon sign (guru bala, Muhurta Ganapati). Windows shorter than 30 days are left out.

### The rest of the wedding day

Each time is a stretch where:
- The rising sign at the venue is not the 8th or 12th from either person's Moon sign.
- The 8th house from that lagna is free of hard planets.
- It is outside Rahu kalaya. Rahu kalaya and the planets' signs are those of each moment's own date, as a search can run past midnight.

Event windows: dressing 5 hours to 90 minutes before the poruwa; leaving home 90 to 15 minutes before; stepping down 30 to 60 minutes after going up (Lankadeepa says about 30 to 35); leaving for the new home 2 to 10 hours after; entering it at least 30 minutes after the departure window ends, preferring fixed signs. With no departure time, no arrival is offered. Every time is worked out for the venue. Milk boiling is not shown: no wedding source we checked includes it.

Sources:
- Lankadeepa (2018) wedding nakath article
- poruwa.lk/blog/?p=260
- prabhashwarastrology.blogspot.com (2018/09)
- porondama.com/en/vivaha-nakath
- Daily Mirror, "Stars and Matrimony"

## 4. For the astrologer

The full question list, with what the site does now and a line for each answer, is `docs/26-deeper-checks-review.md` (Q1 to Q17). The independent review (`docs/26-deeper-checks-independent-verification.md`) settled the transcription of the Vashya, Yoni and Gana tables, Prokerala's worked Papa samya totals and the D7 division. A practitioner still has to decide:

- Which school to follow for the Bhakoot and Nadi exceptions and the Naga dosha reductions.
- The lagna and navamsha couple grades (both are the site's own rule).
- The wedding-day rules: the houses kept free for the times other than the poruwa, the event windows and how late the departure may be.
- The timing rules: the sandhi gaps, the good-years filters and the Saturn stretches.

## 5. Still to do

- **Sinhala review.** Every new Sinhala text was written for this change and needs the Sinhala reviewer: `marriage` and `wedding.day` in `si.yaml`, the new keys in `frontend/messages/si.json`, and the chapter titles in `backend/app/reports/chapter_titles.py`.
- **Page counts.** These are measured with every chapter at about 300 words: 32 pages for a match with full details, 20 by birth stars, 26 for a birth chart. The buying dialog rounds them down to 30, 20 and 25. Measure again if chapters get longer.
