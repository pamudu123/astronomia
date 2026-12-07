# Deeper marriage checks in the paid porondam report (as built)

Date: 2026-12-07. Adds checks beyond the 20 Sinhala porondam to the full (paid) match report, after comparing what other Sri Lankan sites offer.

Every new section is **paid**, and every one says it is **for reference only**: no decision should rest on it. The only free addition is a short note on customs, written as personal belief (docs/18: the site never sells or recommends remedies).

The rules are **provisional** (`marriage_v1`, `provisional: true`) until a practising astrologer confirms them. Section 4 lists what to ask.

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
| Customs many families follow | Free. Bodhi puja, pirith, dana, lamps: described as personal belief, never sold | |

Seven AI chapters read the deeper checks: `match.ashtakoota`, `match.doshas`, `match.navamsha`, `match.talking`, `match.children`, `match.career`, `match.timing`. Each opens from an Explain button in its section and prints in the PDF reading. The chapter rules are in `agent/skills/explain-match/SKILL.md`: possibilities only, no verdict, no remedy, no date for an event, and the reference-only sentence once.

## 2. Where it lives

| Part | Where |
|---|---|
| Rules (every table, with its sources) | `backend/app/data/rules/marriage_v1.yaml`; the day plan in `wedding_si_v1.yaml`, `day_plan` |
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

- **Varna, Graha maitri, Bhakoot, Nadi:** confirmed. onlinejyotish.com (each kootam page), drikpanchang.com (ashta-kuta tutorials), astrotalk.com/matchmaking, aaps.space.
- **Tara:** confirmed: remainders 3, 5 and 7 are bad, 1.5 points each way. Astrotalk also counts 1 as bad; most sources do not.
- **Yoni:** the 27 animals are confirmed. The 14×14 table matches aaps.space in all 196 cells.
- **Gana:** fixed after checking. The groom's group first: Deva {6, 5, 1}, Manushya {6, 6, 0}, Rakshasa {0, 0, 6}. A Deva bride with a Rakshasa groom scores 0; a Rakshasa bride with a Deva groom 1 (onlinejyotish, Astroyogi, Maitreya8).
- **Vashya:** the groups are confirmed. Sources publish **different matrices**. The site uses onlinejyotish's.
- **Bands:** under 18 not recommended, 18 to 24 acceptable (shown as "Partly"), 25 or more good (AstroSage, Astrotalk, hindutone).

### Papa samya

Mars, Saturn, the Sun and Rahu, 1 point each, in the 1st, 2nd, 4th, 7th, 8th and 12th houses. Counted from the lagna in full, from the Moon at a half, from Venus at a quarter. The bride's total should be no more than the groom's.

- Sources: Prokerala's porutham report (sample: apiorigin.prokerala.com/reports/sample/porutham-tamil-en.pdf), roxyapi.com (porutham vs gun milan), blog.indianastrologysoftware.com/?p=221.
- A test repeats Prokerala's sample couple exactly: 3.75 and 6.
- "Partly" when the groom's total is more than twice the bride's (Yenbeeyes, "Dosha Samyam", saptarishisshop.com).

### Naga dosha

Rahu or Ketu in the 1st, 2nd, 7th or 8th house from the lagna or the Moon (astroved.com, Rahu-Kethu dosham). Both people having it, or neither, is balanced.

Reduced when:
- Jupiter is with a node or aspects one (Daily Mirror, "Conjugal blemishes visible at a glance").
- A node is in its strong signs: Rahu in Vrishabha, Mithuna, Kanya or Kumbha; Ketu in Vrischika or Dhanu.

### Lagna compatibility

Not one of the 20 porondam. The two lagnas are counted from each other: 6/8 needs attention, 2/12 is partly, the rest are good. Lords that are the same planet or friends raise the grade one step (thevedichoroscope.com, horoscope matching).

### Navamsha

The navamsha lagnas are counted the same way. When the lords of the two Moons' navamsha signs are the same planet or friends, the grade rises one step (a Bhakoot exception, astrosight.ai).

### Children (D7)

The saptamsha: each sign is cut into 7 parts of 4°17′. An odd sign counts from itself, an even sign from the 7th sign. This is the standard Parashara rule.

### Dasha sandhi

Both people's main periods change within 183 days of each other. Within 365 days is shown as the milder tier, the older Kerala rule.

- Sources: sushmajee.com (sandhi), parasakthifamily.org (dasa porutham), astrosight.ai (dasha sandhi in matching).

### Good years to marry

A period (or sub-period) of Venus, the 7th house ruler or a planet in the 7th house (onlinejyotish lesson 151; Daily Mirror, "Timing of landmark events"). For the bride only, Jupiter must also be in the 2nd, 5th, 7th, 9th or 11th sign from her Moon sign (guru bala, Muhurta Ganapati). Windows shorter than 30 days are left out.

### The rest of the wedding day

Each time is a stretch where:
- The rising sign at the venue is not the 8th or 12th from either Moon sign.
- The 8th house from that lagna is free of hard planets.
- It is outside Rahu kalaya.

Event windows: dressing 5 hours to 90 minutes before the poruwa; leaving home 90 to 15 minutes before; stepping down 30 to 60 minutes after going up (Lankadeepa, 2018); leaving for the new home 2 to 10 hours after; entering it 30 minutes or more after leaving, preferring fixed signs. Milk boiling is not shown: no wedding source supports it.

Sources:
- Lankadeepa (2018) wedding nakath article
- poruwa.lk/blog/?p=260
- prabhashwarastrology.blogspot.com (2018/09)
- porondama.com/en/vivaha-nakath
- Daily Mirror, "Stars and Matrimony"

## 4. For the astrologer

Every item here is something no source settles. All the rest of section 3 is confirmed by at least one published source. The site shows every rule as provisional until these are answered.

1. **Vashya matrix.** onlinejyotish, Astrotalk and Astroyogi publish different tables. Which does the astrologer use?
2. **Yoni, horse with deer.** 3 points (aaps.space, used here) or 1 (PyJHora, nrihearts)?
3. **Navamsha lagna comparison.** No source gives a table for counting the two navamsha lagnas. The site uses the lagna rule (6/8 attention, 2/12 partly) by analogy. Is that how it is read?
4. **Lagna compatibility positions.** Sources disagree on which counts are hard. The site uses 6/8 attention and 2/12 partly.
5. **Naga dosha, the nodes' strong signs.** Sources name Rahu's exaltation differently (Vrishabha or Mithuna). The site counts Vrishabha, Mithuna, Kanya and Kumbha for Rahu, and Vrischika and Dhanu for Ketu.
6. **Wedding-day lagna rule.** Lankadeepa keeps the 6th, 7th and 8th free of hard planets for the poruwa itself. Applied to the other times of the day, that left most days with one or two of the five times (tested on 40 random days). So the site keeps only the 8th free for those times, the rule muhurta practice keeps for every time. Is that acceptable, or do the other times need the poruwa's rule?
7. **Leaving for the new home at night.** The window runs up to 10 hours after the poruwa ends, so it can fall after dark. Do Sri Lankan astrologers allow a night departure?
8. **Dressing time.** Sources disagree. The site uses 5 hours to 90 minutes before the poruwa.
9. **Ashtakoota bands.** 18 to 24 is shown as "Partly". Drik Panchang makes the bands depend on Bhakoot instead. Is the simple banding acceptable for a Sri Lankan audience?

## 5. Still to do

- **Sinhala review.** Every new Sinhala text was written for this change and needs the Sinhala reviewer: `marriage` and `wedding.day` in `si.yaml`, the new keys in `frontend/messages/si.json`, and the chapter titles in `backend/app/reports/chapter_titles.py`.
- **Page counts.** These are measured with every chapter at about 300 words: 32 pages for a match with full details, 20 by birth stars, 26 for a birth chart. The buying dialog rounds them down to 30, 20 and 25. Measure again if chapters get longer.
