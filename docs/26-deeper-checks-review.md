# Porondam deeper checks: for the astrologer and the Sinhala reviewer

Date: 7 December 2026. This document stands on its own: you do not need the site or the code to check it.

## How to use this document

There are two readers:

| Who | What to check | Sections |
|---|---|---|
| **Astrologer** | The rules the site uses to work out each check | Parts 1 to 4 |
| **Sinhala reviewer** | Every new Sinhala sentence the site shows | Part 5 |

**To answer:** write under each question (or in the "Your answer" line), for example:
- "Agree"
- "Change to: …"
- "Leave it out"

Anything you mark as agreed stays as it is. Anything you change, we change in the site and then remove the "not yet confirmed" note.

### Status after the independent review (7 December 2026)

An independent review checked this worksheet against the sources and the code: `docs/26-deeper-checks-independent-verification.md`. What it settled and what we changed:

- **Settled, no answer needed:** the transcription of the chosen Vashya, Yoni and Gana tables; Prokerala's worked Papa samya totals (3.75 and 6); the D7 division. Q1 is answered: those are the site's settings, and nothing says Sri Lankan practice requires them.
- **Fixed in the site:**
  - Dasha sandhi: the gap no longer depends on which partner changes first.
  - Lagna and navamsha: the sentence now always describes the counts, even when friendly lords raise the grade.
  - Wedding day: no arrival without a departure. Arrival is 30 minutes after the departure window *ends*. Each time is checked against its own date's Rahu kalaya.
- **Corrected in this worksheet:** the Lankadeepa rules (Q11, Q13), the dasha sandhi history (Q15), the Ashtakoota middle band (Q5), the Papa samya zero case (Q10), the Jupiter rule for Naga dosha (Part 3C) and the customs note (Part 3K).
- **Still for the astrologer:** Q2 to Q17. The review notes for each are under "Review found".

---

## Part 1. What this is

The site works out the 20 Sinhala porondam for a couple from their birth details. The paid report now adds **deeper checks** beyond the 20 porondam:

- **At a glance:** one grade per check
- **Ashtakoota (36 points)**
- **Papa samya**
- **Naga (Rahu–Ketu) dosha**
- **Lagna compatibility**
- **Navamsha (D9)**
- **Talking and settling disagreements**
- **Children (D7)**
- **Career and moving abroad**
- **Dasha sandhi**
- **Good years to marry**
- **Your first three years**
- **The rest of the wedding day:** under each poruwa time in the wedding finder

What every check says and does:

- **Grades.** Each graded check shows one of three:
  - Good
  - Partly
  - Needs attention
- **Reference only.** Every check carries: *"For your reference only. Please don't make decisions based on this alone: talk it over with your family and an astrologer who reads both full charts."*
- **No remedies.** The site never sells or recommends remedies.
- **Provisional.** Until you confirm the rules, the site also shows: *"These rules have not yet been confirmed by an astrologer."*

### How the charts are calculated

Please tell us if any of these differ from your practice. See Q1.

| Setting | What the site uses |
|---|---|
| Zodiac | Sidereal |
| Ayanamsa | Lahiri |
| Rahu and Ketu | Mean node (Ketu exactly opposite Rahu) |
| Houses | Whole sign: the lagna sign is the 1st house |
| Dasha system | Vimshottari |
| Counting | Inclusive: a sign counts as the 1st from itself |

---

## Part 2. Open questions (no published source settles these)

These are the points where sources disagree or say nothing. The site uses the choice shown under "Now". Each has a line for your answer.

### Q1. Calculation settings
**Now:** Lahiri ayanamsa, mean node, whole-sign houses (table above).
**Question:** Do you use the same? In particular, mean node or true node for Rahu and Ketu?
**Review found:** These are the site's settings as coded. Mean and true node can put a node on opposite sides of a sign boundary. Nothing found makes the mean node compulsory in Sri Lanka.
**Your answer:**

### Q2. Vashya table (Ashtakoota)
**Now:** The onlinejyotish table (Part 3, A.2).
**Review found:** All 25 cells match onlinejyotish. Maitreya's published table differs in 10 of the 25 cells: for example, a four-footed bride with a human groom scores 0 there and 1 here.
**Question:** Which Vashya table do you use? If different, please fill in the table in Part 3, A.2.
**Your answer:**

### Q3. Yoni: horse with deer
**Now:** 3 points out of 4 (aaps.space; all 196 cells match).
**Review found:** PyJHora gives 1 both ways. Maitreya gives 3 for a horse bride with a deer groom and 1 the other way. Maitreya also gives a lion bride with a buffalo groom 2, against 1 here.
**Question:** 3 or 1? Please also mark any other cell of the Yoni table (Part 3, A.5) you read differently.
**Your answer:**

### Q4. Bhakoot and Nadi exceptions
**Now:** None are applied. A bad Bhakoot pair always scores 0, and the same Nadi always scores 0.
**Question:** Should the site apply any exceptions? Common ones:
- Bhakoot: the two Moon sign lords are the same planet or friends.
- Nadi: the same star in different Moon signs, or the same Moon sign with different stars.

**Review found:** "Different padas" alone is broader: two padas of one star can fall in the same sign. A source saying a blemish is lessened does not by itself give the full 7 or 8 points.
If yes, which ones, and do they give the full points?
**Your answer:**

### Q5. Ashtakoota grades
**Now:**
- Under 18: needs attention
- 18 to under 25: partly (24.5 is partly)
- 25 or more: good

These bands are from AstroSage, Astrotalk and hindutone. Drik Panchang makes the reading depend on Bhakoot instead.
**Question:** Are these bands acceptable for Sri Lankan readers, who mainly use the 20 porondam?
**Your answer:**

### Q6. Navamsha lagna comparison
**Now:** No source gives a rule for counting the two navamsha lagnas from each other. The site borrows the lagna rule (Q7):
- 6th/8th from each other: needs attention
- 2nd/12th: partly
- Any other count: good
- One step better when the lords of the two Moons' navamsha signs are the same planet or friends.

**Review found:** No checked text grades two navamsha charts this way, and the lords used to raise the grade (the Moons' navamsha lords) can be different planets from the lagna lords. The page now says the grade borrows the lagna rule.
**Question:** Is this how you would read it? Should the site show the navamsha facts without a grade? If not, what do you look at when comparing two navamsha charts?
**Your answer:**

### Q7. Lagna compatibility positions
**Now:** The groom's lagna counted from the bride's:
- 6/8: needs attention
- 2/12: partly
- Any other count: good
- One step better when the two lagna lords are the same planet or natural friends.

Sources disagree on which counts are hard.
**Review found:** The counts and lords are clear. Grading every other pair good, and the one-step rise, are the site's own rules. No grounds were found to mark 3/11 or 5/9.
**Question:** Are 6/8 and 2/12 the right ones? Should any other count (for example 5/9 or 3/11) be marked?
**Your answer:**

### Q8. Naga dosha: Rahu and Ketu's strong signs
**Now:** Naga dosha is reduced when:
- Rahu is in Vrishabha, Mithuna, Kanya or Kumbha, or
- Ketu is in Vrischika or Dhanu.

Sources name Rahu's exaltation differently (Vrishabha or Mithuna).
**Review found:** The list mixes different kinds of strength, and a strong sign would still need a rule saying it lessens this blemish. The Jupiter reduction is not confirmed either. As the nodes are always opposite, Ketu in Vrischika or Dhanu means Rahu in Vrishabha or Mithuna, so one placement can show both reasons.
**Question:** Should these reductions apply at all? Which signs should count for Rahu, and which for Ketu?
**Your answer:**

### Q9. Naga dosha: houses and points
**Now:** Rahu or Ketu in the 1st, 2nd, 7th or 8th house, counted from the lagna and from the Moon (not from Venus).
**Review found:** The 1/7 and 2/8 axes have published precedent. One matching service uses the lagna, with the Moon only as a fallback. Another uses the lagna, Moon and Venus, more houses, and a two-of-three test. Adding Venus alone would match neither.
**Question:** Which method do you use: lagna or Moon (as now), lagna with the Moon as a fallback, or lagna, Moon and Venus with two of three?
**Your answer:**

### Q10. Papa samya: "partly" and Ketu
**Now:** Three grades:
- **Needs attention:** the bride's total is more than the groom's.
- **Partly:** the groom's total is more than twice the bride's. This is from one source (Yenbeeyes, "Dosha Samyam").
- **Good:** anything else.

Ketu is not counted. A bride's total of 0 is Good whatever the groom's: there is nothing to double.
**Review found:** Prokerala's text names Ketu, but its tables count only these four planets. The "twice" rule comes from Yenbeeyes, who uses different weights.
**Question:** Do you use the "more than twice" rule? Should Ketu count? Is a bride's 0 always Good?
**Your answer:**

### Q11. Wedding day: the lagna rule for the other times
**Now:** For dressing, leaving home, stepping down from the poruwa, leaving for the new home and entering it, a time is good when all of these hold:
- The rising sign at the venue is not the 8th or 12th from either person's Moon sign.
- The **8th** house from that lagna has no hard planet (Sun, Mars, Saturn, Rahu, Ketu).
- It is outside Rahu kalaya.

For the wedding time itself, Lankadeepa (2018) keeps hard planets out of the 6th and 8th, and malefic **aspects** off a strong 7th. The site's poruwa search checks only that no malefic sits in the 7th. Keeping the 6th, 7th and 8th all free for these other times left 32 of 40 sample days with two or fewer of the five times; with only the 8th free, none.
**Question:** Which houses should be free for these other times: the 8th only (now), the 6th and 8th as Lankadeepa gives for the wedding, or something else? Should the poruwa search also check the 6th and 8th, and malefic aspects on the 7th?
**Your answer:**

### Q12. Wedding day: leaving for the new home at night
**Now:** The window runs from 2 to 10 hours after the poruwa time ends, so it can fall after dark.
**Review found:** The Sinhala source weighs the journey's distance and the family's plans, and mentions going home on a later day. It sets no 10-hour limit and no ban after sunset.
**Question:** Do you allow a departure after dark? If not, what is the latest time?
**Your answer:**

### Q13. Wedding day: the windows for each event
**Now:**

| Event | Window searched | Which time is picked |
|---|---|---|
| Dressing | 5 hours to 90 minutes before the poruwa starts | The latest good time |
| Leaving home for the poruwa | 90 to 15 minutes before the poruwa starts | The latest good time |
| Stepping down from the poruwa | 30 to 60 minutes after going up (Lankadeepa says about 30 to 35) | The earliest good time |
| Leaving for the new home | 2 to 10 hours after the poruwa ends | The earliest good time |
| Entering the new home | 3 to 12 hours after the poruwa ends, at least 30 minutes after the departure window ends; none if no departure was found | The earliest good time, preferring a fixed sign (Vrishabha, Simha, Vrischika, Kumbha) |

The ring exchange and tying the fingers are within the poruwa time. Every time is worked out for the venue. Milk boiling is not shown: no wedding source we checked includes it.
**Review found:** The sources support the order of the rites, not these exact offsets or the 30-minute journey.
**Question:** Please correct any window, especially dressing (sources disagree) and stepping down (35 or 60 minutes). Should leaving for and entering the new home use the new home's location instead of the venue?
**Your answer:**

### Q14. Good years to marry
**Now:** A window is shown when **both** of these hold:
- The person is in a main period or sub-period of Venus, of the 7th house ruler, or of a planet in the 7th house.
- For the bride only, Jupiter is in the 2nd, 5th, 7th, 9th or 11th sign from her Moon sign (guru bala).

"Both of you" shows only the stretches that suit both. Windows shorter than 30 days are left out.
**Review found:** Lesson 151 also uses a Jupiter–Saturn double transit. A marriage-timing verse looks at Jupiter for the bride, the Sun for the groom and the Moon for both. Combining these into one ten-year filter is the site's own design.
**Question:** Correct? Should the groom also need something (for example the Sun's position, ravi bala)? Should the Jupiter–Saturn double transit count?
**Your answer:**

### Q15. Dasha sandhi
**Now:** It looks only at main periods (mahadasha), over the next ten years:
- **Strong tier:** both people's main periods change within 183 whole days (six months) of each other.
- **Milder tier:** they change within 365 days.

**Review found:** Prokerala's Kerala report gives six months as the least gap and a year as the ideal. No source ties either figure to a region or a severity, so the site no longer says so.

**Question:** Do you use six months, a year, or something else? Should sub-periods count?
**Your answer:**

### Q16. Your first three years: Saturn
**Now:** For three years from the wedding date, the site shows:
- Each person's periods and sub-periods.
- Two kinds of harder Saturn stretch:
  - **Erashtaka (sade sati):** Saturn in the 12th, 1st or 2nd sign from the Moon.
  - **Ashtama:** Saturn in the 8th.
- Any time both people have a harder stretch at once, and any dasha sandhi.

**Review found:** Saturn 12th, 1st or 2nd from the natal Moon is the Moon-based Janma Erashtaka (now named so). Sri Lankan sources also use lagna-based categories.
**Question:** Should the 4th from the Moon (ardhashtama, kantaka) also count? Should lagna-based stretches be shown?
**Your answer:**

### Q17. Talking, children, career: which factors to show
These three sections show facts only, with no grade. The AI reading describes them as possibilities.

| Section | Facts shown for each person |
|---|---|
| Talking and settling disagreements | Mercury's sign and house; the 3rd house (its sign, its ruler and where the ruler sits, planets in it) |
| Children | The 5th house; Jupiter's sign and house; the saptamsha (D7) lagna and its ruler, the D7 5th house and its ruler, Jupiter in the D7 |
| Career and moving abroad | The 9th, 10th and 12th houses (sign, ruler and where it sits, planets in each) |

**Review found:** These are recognised factors. D10 is the usual extra chart for career. A house position cannot show how a couple settles disagreements, and the D7 is not evidence about fertility, so the wording describes them as the factors looked at.
**Question:** Are these the right factors? Should the D10 be added for career?
**Your answer:**

---

## Part 3. Everything the site uses now (for a full check)

Each rule is marked:

- **Sources agree:** at least one published source gives it, and none we found disagrees.
- **Open:** see the question number in Part 2.

### A. Ashtakoota (36 points)

From the two Moon signs and birth stars. The star groups for Gana, Yoni and Nadi come from the site's 20-porondam rules, so both counts always put a star in the same group.

#### A.1 Varna (1 point): sources agree
| Group | Moon signs |
|---|---|
| Brahmana (highest) | Kataka, Vrischika, Meena |
| Kshatriya | Mesha, Simha, Dhanu |
| Vaishya | Vrishabha, Kanya, Makara |
| Shudra | Mithuna, Tula, Kumbha |

1 point when the groom's group is the same as or higher than the bride's, otherwise 0.

#### A.2 Vashya (2 points): groups agree, table from onlinejyotish, open (Q2)
Groups:

| Group | Moon signs |
|---|---|
| Chatushpada (four-footed) | Mesha, Vrishabha, Dhanu (second half), Makara (first half) |
| Manava (human) | Mithuna, Kanya, Tula, Kumbha, Dhanu (first 15°) |
| Jalachara (water) | Kataka, Meena, Makara (second half) |
| Vanachara (wild) | Simha |
| Keeta (insect) | Vrischika |

Points. Each row is the groom's group and each column the bride's:

| Groom ↓ / Bride → | Chatushpada | Manava | Jalachara | Vanachara | Keeta |
|---|---|---|---|---|---|
| Chatushpada | 2 | 1 | 1 | 0 | 1 |
| Manava | 1 | 2 | 0.5 | 0 | 0 |
| Jalachara | 1 | 0.5 | 2 | 1 | 1 |
| Vanachara | 0 | 0 | 1 | 2 | 0 |
| Keeta | 1 | 1 | 1 | 0 | 2 |

#### A.3 Tara (3 points): sources agree
Each person's star is counted from the other's, and the count is divided by 9. A remainder of 3, 5 or 7 is bad. Each direction that is not bad scores 1.5 points.

Astrotalk also counts a remainder of 1 as bad; most sources do not.

#### A.4 Graha maitri (5 points): sources agree
The two Moon sign lords, by how each regards the other (natural friendship, Parashara):

| Relation | Points |
|---|---|
| Same planet | 5 |
| Friend – friend | 5 |
| Friend – neutral | 4 |
| Neutral – neutral | 3 |
| Friend – enemy | 1 |
| Neutral – enemy | 0.5 |
| Enemy – enemy | 0 |

Natural friendships used:

| Planet | Friends | Enemies | (Others neutral) |
|---|---|---|---|
| Sun | Moon, Mars, Jupiter | Venus, Saturn | Mercury |
| Moon | Sun, Mercury | none | Mars, Jupiter, Venus, Saturn |
| Mars | Sun, Moon, Jupiter | Mercury | Venus, Saturn |
| Mercury | Sun, Venus | Moon | Mars, Jupiter, Saturn |
| Jupiter | Sun, Moon, Mars | Mercury, Venus | Saturn |
| Venus | Mercury, Saturn | Sun, Moon | Mars, Jupiter |
| Saturn | Mercury, Venus | Sun, Moon, Mars | Jupiter |

#### A.5 Yoni (4 points): table from aaps.space, two cells open (Q3)
The 27 stars' animals come from the 20-porondam rules. Points by animal pair (the table is symmetric):

| | Horse | Elephant | Goat | Snake | Dog | Cat | Rat | Cow | Buffalo | Tiger | Deer | Monkey | Mongoose | Lion |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Horse** | 4 | 2 | 2 | 3 | 2 | 2 | 2 | 1 | 0 | 1 | **3** | 3 | 2 | 1 |
| **Elephant** | 2 | 4 | 3 | 3 | 2 | 2 | 2 | 2 | 3 | 1 | 2 | 3 | 2 | 0 |
| **Goat** | 2 | 3 | 4 | 2 | 1 | 2 | 1 | 3 | 3 | 1 | 2 | 0 | 3 | 1 |
| **Snake** | 3 | 3 | 2 | 4 | 2 | 1 | 1 | 1 | 1 | 2 | 2 | 2 | 0 | 2 |
| **Dog** | 2 | 2 | 1 | 2 | 4 | 2 | 1 | 2 | 2 | 1 | 0 | 2 | 1 | 1 |
| **Cat** | 2 | 2 | 2 | 1 | 2 | 4 | 0 | 2 | 2 | 1 | 3 | 3 | 2 | 1 |
| **Rat** | 2 | 2 | 1 | 1 | 1 | 0 | 4 | 2 | 2 | 2 | 2 | 2 | 1 | 2 |
| **Cow** | 1 | 2 | 3 | 1 | 2 | 2 | 2 | 4 | 3 | 0 | 3 | 2 | 2 | 1 |
| **Buffalo** | 0 | 3 | 3 | 1 | 2 | 2 | 2 | 3 | 4 | 1 | 2 | 2 | 2 | 1 |
| **Tiger** | 1 | 1 | 1 | 2 | 1 | 1 | 2 | 0 | 1 | 4 | 1 | 1 | 2 | 1 |
| **Deer** | **3** | 2 | 2 | 2 | 0 | 3 | 2 | 3 | 2 | 1 | 4 | 2 | 2 | 1 |
| **Monkey** | 3 | 3 | 0 | 2 | 2 | 3 | 2 | 2 | 2 | 1 | 2 | 4 | 3 | 2 |
| **Mongoose** | 2 | 2 | 3 | 0 | 1 | 2 | 1 | 2 | 2 | 2 | 2 | 3 | 4 | 2 |
| **Lion** | 1 | 0 | 1 | 2 | 1 | 1 | 2 | 1 | 1 | 1 | 1 | 2 | 2 | 4 |

#### A.6 Gana (6 points): sources agree (corrected after checking)
Each row is the groom's gana and each column the bride's:

| Groom ↓ / Bride → | Deva | Manushya | Rakshasa |
|---|---|---|---|
| Deva | 6 | 5 | 1 |
| Manushya | 6 | 6 | 0 |
| Rakshasa | 0 | 0 | 6 |

#### A.7 Bhakoot (7 points): sources agree, exceptions open (Q4)
The two Moon signs counted from each other. 2/12, 5/9 and 6/8 score 0; every other count scores 7.

#### A.8 Nadi (8 points): sources agree, exceptions open (Q4)
The same Nadi group scores 0; different groups score 8.

#### A.9 Grades: open (Q5)
- Under 18: needs attention
- 18 to under 25: partly
- 25 or more: good

### B. Papa samya: sources agree, the "partly" rule is open (Q10)
- **Planets counted:** Mars, Saturn, the Sun and Rahu, 1 point each. Ketu is not counted.
- **Houses:** the 1st, 2nd, 4th, 7th, 8th and 12th.
- **Points counted from:**
  - The lagna: full weight (×1)
  - The Moon: half (×0.5)
  - Venus: a quarter (×0.25)
- **Grades:**
  - Good: the bride's total is no more than the groom's.
  - Needs attention: the bride's total is more than the groom's.
  - Partly: the groom's total is more than twice the bride's.
  - A bride's total of 0 is Good whatever the groom's.
- **Check:** Prokerala's sample couple gives 3.75 and 6, and the site matches it exactly.

### C. Naga (Rahu–Ketu) dosha: open (Q8, Q9)
- **Present:** Rahu or Ketu in the 1st, 2nd, 7th or 8th house from the lagna or from the Moon.
- **Reduced when** (neither reduction is confirmed, Q8):
  - Rahu or Ketu is in Jupiter's sign, or in the 5th, 7th or 9th sign counted from Jupiter (Jupiter's aspect); or
  - Rahu is in Vrishabha, Mithuna, Kanya or Kumbha; or
  - Ketu is in Vrischika or Dhanu.
- **Grades:**
  - Good: both have it, or neither has it.
  - Partly: only one has it, and it is reduced.
  - Needs attention: only one has it, and it is not reduced.

### D. Lagna compatibility: open (Q7)
Described in Q7.

### E. Navamsha (D9): open (Q6)
- **Facts shown for each person:** the navamsha lagna; the 7th sign, its ruler and the house the ruler is in; Venus, Jupiter and the Moon in the navamsha.
- **Grade:** as described in Q6.

### F. Talking, children, career: facts only, open (Q17)
- **Facts shown:** see the table in Q17.
- **Saptamsha (D7):** each sign is cut into 7 parts of exactly 30°/7 (about 4°17′09″). In an odd sign the parts count from that sign; in an even sign, from the 7th sign from it. This is the standard Parashara rule (sources agree).

### G. Dasha sandhi: open (Q15)
Described in Q15.

### H. Good years to marry: open (Q14)
Described in Q14. It covers the next ten years.

### I. Your first three years: open (Q16)
Described in Q16.

### J. The rest of the wedding day: open (Q11 to Q13)
- **Rules:** described in Q11 to Q13.
- **Time grid:** times are checked every 4 minutes, and a window shorter than 12 minutes is not offered (4 minutes for stepping down). Rahu kalaya and the planets' signs are taken for each moment's own date.

### K. Customs note (free, not graded)
Shown to everyone, word for word:

> Some Sinhala Buddhist families choose a bodhi puja, pirith chanting or an almsgiving (dana) before a wedding. Customs vary by family. These are personal beliefs. Nothing here says you need them, and the site never sells them.

The title is "Customs some families follow". The review found no source for "many Sri Lankan families" or for lighting lamps, so both were taken out.

**Question:** Is this fair and respectful wording?

### L. Left out on purpose
Kala Sarpa yoga, the Upapada and darakaraka, comparing planets across the two charts, in-laws, a months and weekdays calendar, blessing verses and remedies of any kind. Tell us if you think any of these should be added.

---

## Part 4. Sources used

- **Ashtakoota:**
  - onlinejyotish.com (each kootam page)
  - drikpanchang.com (ashta-kuta tutorials)
  - astrotalk.com/matchmaking
  - aaps.space
  - Astroyogi
  - AstroSage
  - hindutone
  - The source code of Maitreya8 and PyJHora
- **Papa samya:**
  - Prokerala porutham report (sample: apiorigin.prokerala.com/reports/sample/porutham-tamil-en.pdf)
  - roxyapi.com
  - blog.indianastrologysoftware.com/?p=221
  - Yenbeeyes, "Dosha Samyam" (saptarishisshop.com)
- **Naga dosha:**
  - astroved.com (Rahu-Kethu dosham)
  - Daily Mirror, "Conjugal blemishes visible at a glance"
- **Lagna:** thevedichoroscope.com (horoscope matching)
- **Navamsha:** astrosight.ai; Parashara (divisional charts)
- **Dasha sandhi:**
  - sushmajee.com
  - parasakthifamily.org (dasa porutham)
  - astrosight.ai
  - Prokerala Kerala porutham report (client-api.prokerala.com/reports/sample/porutham-kerala-en.pdf)
- **Good years:**
  - onlinejyotish lesson 151
  - Daily Mirror, "Timing of landmark events"
  - Muhurta Ganapati 104–107 (guru bala)
- **Wedding day:**
  - Lankadeepa (2018) wedding nakath article
  - poruwa.lk/blog/?p=260
  - prabhashwarastrology.blogspot.com (2018/09)
  - porondama.com/en/vivaha-nakath
  - Daily Mirror, "Stars and Matrimony"

---

## Part 5. Sinhala review

Every Sinhala sentence below was written for this change and has not been checked by a native reader.

**Please check:**
- Correct Sinhala.
- Natural, plain wording.
- The right astrology terms.
- The same meaning as the English.

**Rules for the text:**
- Keep anything in curly brackets, such as `{name}` or `{date}`, exactly as it is: the site fills these in.
- Write a correction in the last column, or leave it empty if the line is fine.

Lines marked ✱ changed after the independent review, which suggested new wording for some of them. The site spells නැකත් the same way everywhere, so the day-plan buttons now use that spelling too. A native reader still needs to check every line, including the changed ones.

### 5.1 The deeper checks section (page and PDF)

All the words of the deeper checks, on the page and in the PDF.

| # | Key | English | Sinhala now | Correction |
|---|---|---|---|---|
| 1 | `marriage.title` | Deeper checks | ගැඹුරු පරීක්ෂා | |
| 2 | `marriage.lead` | Checks beyond the 20 porondam: other counts, the doshas, both navamsha charts and your timing. | පොරොන්දම් 20ට එහා පරීක්ෂා: වෙනත් ගණනයක්, දෝෂ, දෙදෙනාගේම නවාංශක සහ කාලය. | |
| 3 | `marriage.reference_only` | For your reference only. Please don't make decisions based on this alone: talk it over with your family and an astrologer who reads both full charts. | මෙය ඔබේ දැනගැනීමට පමණි. මෙය පමණක් පදනම් කරගෙන තීරණ ගන්න එපා: පවුලේ අය සමඟත්, දෙදෙනාගේම සම්පූර්ණ කේන්දර කියවන ජ්‍යොතිෂවේදියෙකු සමඟත් කතා කරන්න. | |
| 4 ✱ | `marriage.provisional` | These rules have not yet been confirmed by an astrologer. | මෙම රීති සඳහා ජ්‍යොතිෂවේදියෙකුගේ තහවුරු කිරීම තවම ලැබී නැත. | |
| 5 | `marriage.needs_full` | Needs full birth details for both of you. | මේ සඳහා දෙදෙනාගේම සම්පූර්ණ උපන් විස්තර අවශ්‍යයි. | |
| 6 | `marriage.locked` | The deeper checks are in the full report. | ගැඹුරු පරීක්ෂා සම්පූර්ණ වාර්තාවේ ඇත. | |
| 7 | `marriage.loading` | Working out the deeper checks… | ගැඹුරු පරීක්ෂා ගණනය කරමින්… | |
| 8 | `marriage.failed` | The deeper checks could not be loaded. | ගැඹුරු පරීක්ෂා ලබාගත නොහැකි විය. | |
| 9 | `marriage.retry` | Try again | නැවත උත්සාහ කරන්න | |
| 10 | `marriage.bride` | Bride | මනාලිය | |
| 11 | `marriage.groom` | Groom | මනාලයා | |
| 12 | `marriage.grade.good` | Good | හොඳයි | |
| 13 | `marriage.grade.medium` | Partly | අර්ධ වශයෙන් | |
| 14 | `marriage.grade.attention` | Needs attention | අවධානය යොමු කරන්න | |
| 15 | `marriage.glance.title` | At a glance | එක බැල්මකින් | |
| 16 | `marriage.glance.lead` | Every deeper check in one place. Details are further down. | සියලු ගැඹුරු පරීක්ෂා එක තැනක. විස්තර පහළින්. | |
| 17 | `marriage.glance.row.ashtakoota` | Ashtakoota (36 points) | අෂ්ටකූට (ලකුණු 36) | |
| 18 | `marriage.glance.row.papa_samya` | Papa samya | පාප සාම්‍යය | |
| 19 | `marriage.glance.row.naga` | Naga (Rahu–Ketu) dosha | නාග (රාහු–කේතු) දෝෂය | |
| 20 | `marriage.glance.row.lagna` | Lagna compatibility | ලග්න ගැළපීම | |
| 21 | `marriage.glance.row.navamsha` | Navamsha (D9) | නවාංශකය (D9) | |
| 22 | `marriage.glance.row.sandhi` | Dasha sandhi | දශා සන්ධිය | |
| 23 | `marriage.point.lagna` | the lagna | ලග්නය | |
| 24 | `marriage.point.moon` | the Moon | චන්ද්‍රයා | |
| 25 | `marriage.point.venus` | Venus | සිකුරු | |
| 26 | `marriage.relation.same` | the same planet | එකම ග්‍රහයා | |
| 27 | `marriage.relation.friends` | friends | මිත්‍රයන් | |
| 28 | `marriage.relation.neutral` | neutral to each other | සම | |
| 29 | `marriage.relation.enemies` | not friendly | මිත්‍ර නොවේ | |
| 30 ✱ | `marriage.relation.mixed` | on different terms with each other | එකිනෙකා කෙරෙහි දක්වන සම්බන්ධතාව වෙනස් | |
| 31 | `marriage.house_row` | {sign}, ruled by {lord}, which sits in the {lord_house} house. | {sign}, අධිපති {lord}, සිටින්නේ {lord_house} භාවයේ. | |
| 32 | `marriage.planets_in` | Planets in it: {planets}. | එහි ග්‍රහයන්: {planets}. | |
| 33 | `marriage.no_planets` | No planets in it. | එහි ග්‍රහයන් නැත. | |
| 34 | `marriage.ashtakoota.title` | Ashtakoota (36 points) | අෂ්ටකූට (ලකුණු 36) | |
| 35 | `marriage.ashtakoota.lead` | The North Indian count. It weighs eight factors out of 36 points. | උතුරු ඉන්දියානු ගණනය. සාධක අටක් ලකුණු 36කින් මනිනවා. | |
| 36 | `marriage.ashtakoota.total` | {total} of 36 | 36න් {total} | |
| 37 ✱ | `marriage.ashtakoota.enough` | Most guides take under 18 of 36 as not recommended, from 18 to under 25 as acceptable and 25 or more as good. | බොහෝ මාර්ගෝපදේශ 36න් 18ට අඩු නම් නිර්දේශ නොකරයි, 18 සිට 25ට අඩු ලකුණු පිළිගත හැකි ලෙසත්, 25 හෝ ඊට වැඩි නම් හොඳ ලෙසත් සලකයි. | |
| 38 | `marriage.ashtakoota.differs` | Ashtakoota weighs the factors differently from the 20 Sinhala porondam, so the two can disagree. Neither replaces reading both charts. | අෂ්ටකූට සාධක මනින්නේ සිංහල පොරොන්දම් 20ට වඩා වෙනස් ආකාරයකටයි. ඒ නිසා දෙක එකඟ නොවිය හැකියි. කේන්දර දෙකම කියවීමට කිසිවක් ආදේශ නොවේ. | |
| 39 | `marriage.ashtakoota.points` | {points} of {out_of} | {out_of}න් {points} | |
| 40 | `marriage.koota.varna.name` | Varna | වර්ණ | |
| 41 | `marriage.koota.varna.meaning` | Outlook and roles in the home | ආකල්ප සහ නිවසේ භූමිකා | |
| 42 | `marriage.koota.vashya.name` | Vashya | වශ්‍ය | |
| 43 ✱ | `marriage.koota.vashya.meaning` | Mutual pull and give and take | අන්‍යෝන්‍ය ආකර්ෂණය සහ එකිනෙකාට ඉඩ දීම | |
| 44 | `marriage.koota.tara.name` | Tara | තාරා | |
| 45 ✱ | `marriage.koota.tara.meaning` | Birth star harmony and wellbeing | උපන් නැකත්වල ගැළපීම සහ යහපැවැත්ම | |
| 46 | `marriage.koota.yoni.name` | Yoni | යෝනි | |
| 47 | `marriage.koota.yoni.meaning` | Natural attraction and ease | ස්වභාවික ආකර්ෂණය සහ සුවපහසුව | |
| 48 | `marriage.koota.graha.name` | Graha maitri | ග්‍රහ මෛත්‍රී | |
| 49 | `marriage.koota.graha.meaning` | How your minds meet: the Moon sign lords | සිත් ගැළපීම: චන්ද්‍ර රාශි අධිපතීන් | |
| 50 | `marriage.koota.gana.name` | Gana | ගණ | |
| 51 | `marriage.koota.gana.meaning` | Temperament | ස්වභාවය | |
| 52 | `marriage.koota.bhakoot.name` | Bhakoot | භකූට | |
| 53 | `marriage.koota.bhakoot.meaning` | The two Moon signs: family life and prosperity | චන්ද්‍ර රාශි දෙක: පවුල් ජීවිතය සහ සෞභාග්‍යය | |
| 54 | `marriage.koota.nadi.name` | Nadi | නාඩි | |
| 55 | `marriage.koota.nadi.meaning` | Constitution and health together | දෙදෙනාගේ ශරීර ස්වභාවය සහ සෞඛ්‍යය | |
| 56 | `marriage.vashya_group.chatushpada` | four-footed | චතුෂ්පාද | |
| 57 | `marriage.vashya_group.manava` | human | මානව | |
| 58 | `marriage.vashya_group.jalachara` | water | ජලචර | |
| 59 ✱ | `marriage.vashya_group.vanachara` | wild (lion) | වනචර (සිංහ කාණ්ඩය) | |
| 60 | `marriage.vashya_group.keeta` | insect | කීට | |
| 61 | `marriage.papa.title` | Papa samya | පාප සාම්‍යය | |
| 62 | `marriage.papa.lead` | Mars, Saturn, the Sun and Rahu in the 1st, 2nd, 4th, 7th, 8th and 12th houses give each of you a total: a point each counted from the lagna, a half from the Moon and a quarter from Venus. Tradition wants the bride's total no more than the groom's. | 1, 2, 4, 7, 8, 12 භාවවල සිටින කුජ, සෙනසුරු, රවි සහ රාහු එක් එක් අයට ලකුණු එකතුවක් දෙයි: ලග්නයෙන් ගණන් කළ විට එක් ලකුණක්, චන්ද්‍රයාගෙන් භාගයක්, සිකුරුගෙන් හතරෙන් එකක්. සම්ප්‍රදාය අනුව මනාලියගේ එකතුව මනාලයාගේ එකතුවට වඩා වැඩි නොවිය යුතුයි. | |
| 63 | `marriage.papa.total` | Total {total} | එකතුව {total} | |
| 64 ✱ | `marriage.papa.row` | {planet} in the {house} house from {point} | {point} මුල් කරගෙන {house} භාවයේ {planet} | |
| 65 | `marriage.papa.none` | None of these planets is in those houses. | මෙම භාවවල මෙම ග්‍රහයන් කිසිවෙක් නැත. | |
| 66 | `marriage.papa.good` | The bride's total is no more than the groom's: balanced. | මනාලියගේ එකතුව මනාලයාගේ එකතුවට වඩා වැඩි නැත: සමබරයි. | |
| 67 | `marriage.papa.medium` | The groom's total is more than twice the bride's. It passes, but some astrologers prefer the two closer. | මනාලයාගේ එකතුව මනාලියගේ එකතුව මෙන් දෙගුණයකට වඩා වැඩියි. එය සමත් වුවත්, සමහර ජ්‍යොතිෂවේදීන් දෙක වඩා ළඟින් තිබීමට කැමතියි. | |
| 68 | `marriage.papa.attention` | The bride's total is more than the groom's. Tradition asks an astrologer to look at both charts. | මනාලියගේ එකතුව මනාලයාගේ එකතුවට වඩා වැඩියි. කේන්දර දෙකම ජ්‍යොතිෂවේදියෙකු ලවා බැලීමට සම්ප්‍රදාය කියයි. | |
| 69 | `marriage.naga.title` | Naga (Rahu–Ketu) dosha | නාග (රාහු–කේතු) දෝෂය | |
| 70 | `marriage.naga.lead` | Rahu or Ketu in the 1st, 2nd, 7th or 8th house, counted from the lagna or the Moon. | ලග්නයෙන් හෝ චන්ද්‍රයාගෙන් ගණන් කළ 1, 2, 7 හෝ 8 භාවයේ රාහු හෝ කේතු. | |
| 71 | `marriage.naga.present` | Present | ඇත | |
| 72 | `marriage.naga.reduced` | Present, reduced | ඇත, අඩු වී ඇත | |
| 73 | `marriage.naga.absent` | Not present | නැත | |
| 74 ✱ | `marriage.naga.row` | {node} in the {house} house from {point} | {point} මුල් කරගෙන {house} භාවයේ {node} | |
| 75 ✱ | `marriage.naga.cancel.jupiter_aspects_node` | Jupiter is in the same sign as Rahu or Ketu, or aspects one of them (Rahu or Ketu 5th, 7th or 9th from Jupiter) | රාහු හෝ කේතු ගුරු සමඟ එකම රාශියේ සිටී, නැතහොත් ගුරුගේ දෘෂ්ටියට ලක් වේ (ගුරුගෙන් 5, 7 හෝ 9 රාශියේ) | |
| 76 | `marriage.naga.cancel.node_in_signs` | Rahu is in Vrishabha, Mithuna, Kanya or Kumbha | රාහු වෘෂභ, මිථුන, කන්‍යා හෝ කුම්භ රාශියේ සිටියි | |
| 77 | `marriage.naga.cancel.ketu_in_signs` | Ketu is in Vrischika or Dhanu | කේතු වෘශ්චික හෝ ධනු රාශියේ සිටියි | |
| 78 | `marriage.naga.both` | Both of you have it. Tradition treats this as balanced. | දෙදෙනාටම මෙය ඇත. සම්ප්‍රදාය එය සමබර ලෙස සලකයි. | |
| 79 | `marriage.naga.neither` | Neither of you has it. | දෙදෙනාටම මෙය නැත. | |
| 80 | `marriage.naga.bride_only` | Only the bride has it. | මෙය ඇත්තේ මනාලියට පමණි. | |
| 81 | `marriage.naga.groom_only` | Only the groom has it. | මෙය ඇත්තේ මනාලයාට පමණි. | |
| 82 | `marriage.lagna.title` | Lagna compatibility | ලග්න ගැළපීම | |
| 83 | `marriage.lagna.lead` | How your two rising signs sit from each other, and whether their lords are friends. Not one of the 20 porondam: a check astrologers make on the whole charts. | ඔබ දෙදෙනාගේ ලග්න එකිනෙකින් පිහිටන ආකාරය සහ ඒවායේ අධිපතීන් මිත්‍රද යන්න. මෙය පොරොන්දම් 20න් එකක් නොවේ: ජ්‍යොතිෂවේදීන් සම්පූර්ණ කේන්දර දෙක බලා කරන පරීක්ෂාවකි. | |
| 84 ✱ | `marriage.lagna.softened` | Because of how the lords get on, this is one step milder. | අධිපතීන් අතර සම්බන්ධතාව නිසා මෙය එක් පියවරකින් මෘදු වේ. | |
| 85 ✱ | `marriage.lagna.row` | The groom's lagna is the {count} sign from the bride's, and hers the {back} from his. Their lords are {lords}. | මනාලයාගේ ලග්නය මනාලියගේ ලග්නයෙන් {count} රාශියයි. මනාලියගේ ලග්නය මනාලයාගේ ලග්නයෙන් {back} රාශියයි. අධිපතීන් {lords}. | |
| 86 | `marriage.lagna.good` | The two lagnas sit well together. | ලග්න දෙක හොඳින් ගැළපේ. | |
| 87 | `marriage.lagna.medium` | The lagnas are 2nd and 12th from each other: they agree partly. | ලග්න එකිනෙකින් 2 සහ 12 වේ: අර්ධ වශයෙන් ගැළපේ. | |
| 88 | `marriage.lagna.attention` | The lagnas are 6th and 8th from each other, a pairing tradition looks at closely. | ලග්න එකිනෙකින් 6 සහ 8 වේ. සම්ප්‍රදාය මෙය සමීපව සලකා බලයි. | |
| 89 | `marriage.navamsha.title` | Navamsha (D9) | නවාංශකය (D9) | |
| 90 ✱ | `marriage.navamsha.lead` | The navamsha is the chart astrologers read most closely for marriage. The grade here borrows the lagna rule: no published source gives one for comparing two navamsha charts. | විවාහය සඳහා ජ්‍යොතිෂවේදීන් වැඩියෙන්ම බලන්නේ නවාංශකයයි. මෙහි ශ්‍රේණිය ලග්න රීතියෙන් ගත් එකකි: නවාංශක කේන්දර දෙකක් සැසඳීමට එවැනි රීතියක් කිසිදු ප්‍රකාශිත මූලාශ්‍රයක නැත. | |
| 91 | `marriage.navamsha.lagna` | Navamsha lagna | නවාංශක ලග්නය | |
| 92 | `marriage.navamsha.seventh` | 7th house | 7 වැනි භාවය | |
| 93 | `marriage.navamsha.seventh_lord` | 7th house ruler | 7 වැනි භාවාධිපති | |
| 94 | `marriage.navamsha.venus` | Venus | සිකුරු | |
| 95 | `marriage.navamsha.jupiter` | Jupiter | ගුරු | |
| 96 | `marriage.navamsha.in_house` | {sign}, {house} house | {sign}, {house} භාවය | |
| 97 ✱ | `marriage.navamsha.pair` | The groom's navamsha lagna is the {count} sign from the bride's, and hers the {back} from his. Their lords are {lords}. | මනාලයාගේ නවාංශක ලග්නය මනාලියගේ නවාංශක ලග්නයෙන් {count} රාශියයි. මනාලියගේ නවාංශක ලග්නය මනාලයාගේ නවාංශක ලග්නයෙන් {back} රාශියයි. අධිපතීන් {lords}. | |
| 98 | `marriage.navamsha.good` | The two navamsha lagnas sit well together. | නවාංශක ලග්න දෙක හොඳින් ගැළපේ. | |
| 99 | `marriage.navamsha.medium` | The navamsha lagnas are 2nd and 12th from each other: they agree partly. | නවාංශක ලග්න එකිනෙකින් 2 සහ 12 වේ: අර්ධ වශයෙන් ගැළපේ. | |
| 100 | `marriage.navamsha.attention` | The navamsha lagnas are 6th and 8th from each other, a pairing tradition looks at closely. | නවාංශක ලග්න එකිනෙකින් 6 සහ 8 වේ. සම්ප්‍රදාය මෙය සමීපව සලකා බලයි. | |
| 101 | `marriage.navamsha.moon` | Moon | චන්ද්‍රයා | |
| 102 | `marriage.navamsha.moons` | The lords of your two Moons' navamsha signs are {relation}. | ඔබ දෙදෙනාගේ චන්ද්‍රයන්ගේ නවාංශක රාශිවල අධිපතීන් {relation}. | |
| 103 ✱ | `marriage.navamsha.softened` | Because of how those lords get on, the result rises one step. | එම අධිපතීන් අතර සම්බන්ධතාව නිසා ප්‍රතිඵලය එක් පියවරකින් ඉහළ යයි. | |
| 104 ✱ | `marriage.children.title` | Children (D7) | දරුවන් (සප්තාංශකය, D7) | |
| 105 | `marriage.children.lead` | What each chart draws attention to about children, from the 5th house, Jupiter and the saptamsha (D7). Possibilities only, never a forecast. | 5 වැනි භාවය, ගුරු සහ සප්තාංශකය (D7) අනුව දරුවන් ගැන එක් එක් කේන්දරය අවධානය යොමු කරන දේ. හැකියාවන් පමණි, කිසිසේත් අනාවැකියක් නොවේ. | |
| 106 | `marriage.children.fifth` | 5th house | 5 වැනි භාවය | |
| 107 | `marriage.children.jupiter` | Jupiter | ගුරු | |
| 108 | `marriage.children.d7_lagna` | Saptamsha lagna | සප්තාංශක ලග්නය | |
| 109 | `marriage.children.d7_fifth` | 5th house of the saptamsha | සප්තාංශකයේ 5 වැනි භාවය | |
| 110 | `marriage.children.d7_jupiter` | Jupiter in the saptamsha | සප්තාංශකයේ ගුරු | |
| 111 | `marriage.children.ruled_by` | {sign}, ruled by {lord} | {sign}, අධිපති {lord} | |
| 112 | `marriage.talking.title` | Talking and settling disagreements | කතා කිරීම සහ මතභේද විසඳීම | |
| 113 ✱ | `marriage.talking.lead` | Mercury and the 3rd house are the factors astrologers look at for how a person communicates. | මෙහිදී අදහස් හුවමාරුව ගැන සලකා බැලීමට බුධගේ පිහිටීම සහ 3 වැනි භාවය යොදා ගනී. | |
| 114 | `marriage.talking.mercury` | Mercury | බුධ | |
| 115 | `marriage.talking.third` | 3rd house | 3 වැනි භාවය | |
| 116 ✱ | `marriage.career.title` | Career and moving abroad | රැකියාව සහ විදේශයක පදිංචියට යාම | |
| 117 | `marriage.career.lead` | The 10th house (work), 9th (long journeys and higher learning) and 12th (abroad) in each chart. | එක් එක් කේන්දරයේ 10 වැනි භාවය (රැකියාව), 9 වැනි (දුර ගමන් සහ උසස් අධ්‍යාපනය) සහ 12 වැනි (විදෙස්). | |
| 118 | `marriage.career.house.9` | 9th house: long journeys | 9 වැනි භාවය: දුර ගමන් | |
| 119 | `marriage.career.house.10` | 10th house: work | 10 වැනි භාවය: රැකියාව | |
| 120 | `marriage.career.house.12` | 12th house: abroad | 12 වැනි භාවය: විදෙස් | |
| 121 | `marriage.sandhi.title` | Dasha sandhi | දශා සන්ධිය | |
| 122 ✱ | `marriage.sandhi.lead` | When both of your main dasha periods change within about six months of each other, tradition calls it dasha sandhi and asks for extra care around those dates. Changes within a year are shown as a milder tier. | ඔබ දෙදෙනාගේ මහ දශා මාස හයක පමණ කාලයක් ඇතුළත වෙනස් වන විට සම්ප්‍රදාය එය දශා සන්ධිය ලෙස හඳුන්වා, ඒ දිනවල අමතර සැලකිල්ලක් ඉල්ලයි. වසරක් ඇතුළත වෙනස්වීම් මෙහි මෘදු ලෙස පෙන්වයි. | |
| 123 | `marriage.sandhi.none` | No main period changes fall close together in the next ten years. | ඉදිරි වසර දහය තුළ මහ දශා වෙනස්වීම් එකිනෙකට ළං නොවේ. | |
| 124 | `marriage.sandhi.strong` | Within six months | මාස හයක් ඇතුළත | |
| 125 | `marriage.sandhi.mild` | Within a year (milder) | වසරක් ඇතුළත (මෘදු) | |
| 126 | `marriage.sandhi.row` | {name}: {from} to {to} on {date} | {name}: {date} දින {from} සිට {to} දක්වා | |
| 127 | `marriage.sandhi.gap` | {days} days apart | දින {days}ක පරතරය | |
| 128 | `marriage.good_years.title` | Good years to marry | විවාහයට හොඳ කාල | |
| 129 | `marriage.good_years.lead` | Periods ruled by Venus, the 7th house ruler or a planet in the 7th house. For the bride, Jupiter must also be in the 2nd, 5th, 7th, 9th or 11th sign from her Moon sign (guru bala), as tradition checks it for the bride. | සිකුරු, 7 වැනි භාවාධිපති හෝ 7 වැනි භාවයේ සිටින ග්‍රහයෙකුගේ කාල. සම්ප්‍රදාය ගුරු බලය බලන්නේ මනාලියට නිසා, ඇයට ගුරු ඇයගේ චන්ද්‍ර රාශියෙන් 2, 5, 7, 9 හෝ 11 රාශියේ සිටිය යුතුයි. | |
| 130 | `marriage.good_years.both` | Windows that suit you both | දෙදෙනාටම ගැළපෙන කාල | |
| 131 | `marriage.good_years.own` | Each of you | එක් එක් අයට | |
| 132 ✱ | `marriage.good_years.none` | No window meets these rules for both of you in the next ten years. Each person's own windows are below. | ඉදිරි වසර දහය තුළ මෙම නිර්ණායක අනුව දෙදෙනාටම පොදු කාලයක් හමු නොවීය. එක් එක් අයගේ කාල පහළින්. | |
| 133 ✱ | `marriage.good_years.none_own` | No window meets these rules in the next ten years. | ඉදිරි වසර දහය තුළ මෙම නිර්ණායක අනුව කාලයක් හමු නොවීය. | |
| 134 | `marriage.good_years.lords` | Periods of {lords} | {lords} කාල | |
| 135 | `marriage.good_years.window` | {from} to {to} | {from} සිට {to} දක්වා | |
| 136 | `marriage.first_years.title` | Your first three years | ඔබේ පළමු වසර තුන | |
| 137 | `marriage.first_years.lead` | Pick the wedding date you have in mind to see each of your periods and Saturn's stretches in the three years after it. | ඔබ සිතා සිටින විවාහ දිනය තෝරන්න. ඉන් පසු වසර තුනේ ඔබ දෙදෙනාගේ කාල සහ සෙනසුරුගේ අපහසු කාල පෙනේ. | |
| 138 | `marriage.first_years.date` | Wedding date | විවාහ දිනය | |
| 139 | `marriage.first_years.show` | Show | පෙන්වන්න | |
| 140 | `marriage.first_years.periods` | Periods | කාල | |
| 141 | `marriage.first_years.period` | {main} main period, {sub} sub period | {main} මහ දශාව, {sub} අතුරු දශාව | |
| 142 | `marriage.first_years.saturn` | Saturn | සෙනසුරු | |
| 143 | `marriage.first_years.saturn_none` | No harder Saturn stretch in these years. | මෙම වසරවල සෙනසුරුගේ අපහසු කාලයක් නැත. | |
| 144 | `marriage.first_years.saturn_both` | Both of you in a Saturn stretch | දෙදෙනාම සෙනසුරු කාලයක | |
| 145 | `marriage.first_years.sandhi` | Dasha sandhi in these years | මෙම වසරවල දශා සන්ධිය | |
| 146 ✱ | `marriage.first_years.erashtaka` | Saturn in the 12th, 1st or 2nd sign from the Moon (Janma Erashtaka) | චන්ද්‍රයාගෙන් 12, 1 හෝ 2 රාශියේ සෙනසුරු (ජන්ම ඒරාෂ්ටකය) | |
| 147 | `marriage.first_years.ashtama` | Saturn in the 8th sign from the Moon | චන්ද්‍රයාගෙන් 8 වැනි රාශියේ සෙනසුරු | |
| 148 ✱ | `marriage.observances.title` | Customs some families follow | ඇතැම් පවුල් අනුගමනය කරන සිරිත් | |
| 149 ✱ | `marriage.observances.text` | Some Sinhala Buddhist families choose a bodhi puja, pirith chanting or an almsgiving (dana) before a wedding. Customs vary by family. These are personal beliefs. Nothing here says you need them, and the site never sells them. | ඇතැම් සිංහල බෞද්ධ පවුල් විවාහයට පෙර බෝධි පූජාවක්, පිරිත් සජ්ඣායනාවක් හෝ දානයක් පවත්වති. සිරිත් පවුලෙන් පවුලට වෙනස් වේ. මේවා පුද්ගලික විශ්වාසයන්ය. ඔබට මේවා අවශ්‍ය යැයි මෙහි කියන්නේ නැත, වෙබ් අඩවිය කිසි විටෙක මේවා විකුණන්නේද නැත. | |

### 5.2 The rest of the wedding day (labels)

| # | Key | English | Sinhala now | Correction |
|---|---|---|---|---|
| 1 | `wedding.day.title` | The rest of the day | දවසේ අනෙක් නැකත් | |
| 2 | `wedding.day.lead` | Times for the other parts of the day, around this poruwa time. | මෙම පෝරුවේ වේලාව වටා දවසේ අනෙක් කටයුතු සඳහා වේලාවන්. | |
| 3 | `wedding.day.button` | Plan the day | දවස සැලසුම් කරන්න | |
| 4 | `wedding.day.event.dressing` | Dressing | ඇඳුම් ඇඳීම | |
| 5 | `wedding.day.event.leaving_home` | Leaving home for the poruwa | පෝරුවට නිවසින් පිටත්වීම | |
| 6 ✱ | `wedding.day.event.departure` | Leaving for the new home | නව නිවස බලා පිටත්වීම | |
| 7 | `wedding.day.event.poruwa_down` | Stepping down from the poruwa | පෝරුවෙන් බැසීම | |
| 8 ✱ | `wedding.day.event.arrival` | Entering the new home | නව නිවසට ඇතුළු වීම | |
| 9 | `wedding.day.ring` | The ring exchange and the tying of the fingers take place within the poruwa time. | මුදු මාරුව සහ ඇඟිලි බැඳීම පෝරුවේ වේලාව ඇතුළත සිදු වේ. | |
| 10 | `wedding.day.missing` | No good time was found for: {events}. Ask your astrologer. | මේවාට හොඳ වේලාවක් හමු නොවීය: {events}. ඔබේ ජ්‍යොතිෂවේදියාගෙන් අසන්න. | |
| 11 | `wedding.day.lagna` | Lagna {lagna} | ලග්නය {lagna} | |
| 12 ✱ | `wedding.day.note` | Each time is chosen by the rising sign at the venue: not the 8th or 12th from either person's Moon sign, with no hard planet in the 8th from it, and outside Rahu kalaya. For your reference only: confirm every time with your astrologer before you plan. | එක් එක් වේලාව තෝරන්නේ උත්සව ස්ථානයේ උදාවන ලග්නය අනුවයි: මනාලියගේ හෝ මනාලයාගේ ජන්ම චන්ද්‍ර රාශියෙන් ගණන් කළ විට 8 වැනි හෝ 12 වැනි රාශිය නොවන, එයින් 8 වැනි භාවයේ පාප ග්‍රහයෙකු නැති, රාහු කාලයෙන් පිටත වේලාවක්. මෙය ඔබේ දැනගැනීමට පමණි: සැලසුම් කිරීමට පෙර සෑම වේලාවක්ම ඔබේ ජ්‍යොතිෂවේදියා සමඟ තහවුරු කරගන්න. | |

### 5.3 Buttons and the buying dialog

| # | Key | English | Sinhala now | Correction |
|---|---|---|---|---|
| 1 ✱ | `porondam.wedding.day.button` | Plan the rest of the day | දවසේ අනෙක් නැකත් බලන්න | |
| 2 ✱ | `porondam.wedding.day.hide` | Hide the day plan | දවසේ නැකත් සඟවන්න | |
| 3 | `porondam.wedding.day.working` | Working out the times… | වේලාවන් සොයමින්… | |
| 4 ✱ | `porondam.wedding.day.failed` | The day plan could not be worked out. Try again. | දවසේ නැකත් සෙවීමට නොහැකි විය. නැවත උත්සාහ කරන්න. | |
| 5 ✱ | `porondam.wedding.day.title` | The rest of the day | දවසේ අනෙක් නැකත් | |
| 6 | `porondam.wedding.day.time` | {start} to {end} | {start} සිට {end} දක්වා | |
| 7 | `porondam.wedding.day.lagna` | Lagna {lagna} | {lagna} ලග්නය | |
| 8 | `porondam.wedding.day.missing` | No good time was found for: {events}. Ask your astrologer. | මේවාට හොඳ වේලාවක් හමු නොවීය: {events}. ඔබේ ජ්‍යොතිෂවේදියාගෙන් අසන්න. | |
| 9 | `paid.includes.deeper` | Deeper checks: Ashtakoota, Papa samya, Naga dosha, both navamsha charts, children, career and the good years to marry | ගැඹුරු පරීක්ෂා: අෂ්ටකූට, පාප සාම්‍යය, නාග දෝෂය, නවාංශ කේන්දර දෙක, දරුවන්, රැකියාව සහ විවාහයට සුබ වසර | |
| 10 | `paid.includes.deeperStars` | The 36-point Ashtakoota count beside the 20 porondam | පොරොන්දම් 20 සමඟ ලකුණු 36ක අෂ්ටකූට ගැළපීම | |
| 11 | `paid.includes.pdf` | The full PDF with the AI reading, about {pages} pages | AI විස්තරය සමඟ සම්පූර්ණ PDF වාර්තාව, පිටු {pages}ක් පමණ | |

### 5.4 AI chapter titles

Shown above each AI chapter on the page and in the PDF.

| # | Key | English | Sinhala now | Correction |
|---|---|---|---|---|
| 1 | `match.ashtakoota` | The 36-point count (Ashtakoota) | අෂ්ටකූට ගැළපීම (ලකුණු 36) | |
| 2 | `match.doshas` | Papa samya and Naga dosha | පාප සාම්‍යය සහ නාග දෝෂය | |
| 3 | `match.navamsha` | Your lagnas and navamsha charts | ලග්න සහ නවාංශ කේන්දර | |
| 4 ✱ | `match.talking` | Talking things through | කරුණු සාකච්ඡා කිරීම | |
| 5 ✱ | `match.children` | Children (D7) | දරුවන් (සප්තාංශකය, D7) | |
| 6 ✱ | `match.career` | Career and moving abroad | රැකියාව සහ විදේශයක පදිංචියට යාම | |
| 7 | `match.timing` | Timing: dasha changes and good years | කාලය: දශා මාරු සහ සුබ වසර | |

---

Thank you. Send the answers back in this file, or as a list by question number (Q2 to Q17) and line number (Part 5).
