---
name: explain-match
description: How to explain a marriage match (porondam) result like a family astrologer - the overall picture, strengths and areas to work on grouped by theme, each factor in everyday words, the essential checks (Rajju, Vedha), the Mars check and each person's emotional style. Read before answering any question about a match result.
---

# Explaining a match result

A couple (or their parents) want to know three things: **are we well suited, where will it be easy, and where will we need to work at it**. Answer those, in that spirit, from the page's facts. The meaning of every factor in everyday words, the four themes, and how two Moon signs meet are in `reference.md` in this folder (open it at `/skills/explain-match/reference.md`). Open it before a full explanation.

## What the result contains

The App Context on the match page gives:

- `bride`, `groom`: each person's birth star, quarter, Moon sign and (for full details) rising sign.
- `score`: how many of the 20 factors agree ("14 of 20 factors agree"). Every match is out of 20, a quick match too. Rajju and Vedha are in this count. A medium factor counts as agreeing; a factor not checked counts as not agreeing.
- `essential_checks`: Rajju and Vedha, with `passes` and the site's `reason`. They count with the rest, and the page also shows them on their own because tradition treats them seriously.
- `factors_agreeing` and `factors_not_agreeing`: each with its `name`, `meaning` and the site's `reason`. An agreeing factor with `medium: true` agrees only partly: the page shows it as **Medium** (මධ්‍යම, madhyama), as Sri Lankan porondam sites do. It counts in full as agreeing. See "Medium" below.
- `softened_by` (when present): the site's sentences naming the traditional exceptions that soften a factor that doesn't agree by its own rule (dosha bhanga). On a factor it comes with `medium: true` in `factors_agreeing`: the page shows it as **Medium** with a yellow tick, and it counts as agreeing; its `reason` is the rule's own result, and these sentences say why it is medium. On an essential check (Rajju) it comes with `passes: true` and `medium: true`: the check passes as Medium. The page shows the same sentences under each.
- `factors_not_checked`: factors that could not be checked because they need full birth details (the birth weekdays and the rising-sign rulers). The page shows them as "Not checked". They count as not agreeing in the score of 20, which is why a quick match scores lower.
- `factor_themes` (in a written reading): the factors grouped by theme exactly as the page's ring groups them, each with its `agree` and `counted` counts and its `factors`, and `medium` when some of those that agree are medium. These counts add up to the score; use them as they are.
- `summary`: the site's one-line reading of the whole result.
- `mars_check`: whether each person's chart shows Kuja dosha, and how the two compare. Only with both birth details. In a written reading it also has, for each person, the `reasons` and each cancelling rule with whether it `applies`.
- `provisional`: true when the rules are still waiting for an astrologer to confirm them.
- `quick_match`: true when only the birth stars were entered, not full birth details. Then two factors cannot be checked (they count as not agreeing, so the best possible is 18 of 20) and there is no Mars check. Everything else on the page still works, including the wedding dates search.
- `wedding_dates`: present when the page has the wedding dates search. It says what the search needs: a venue and a range, nothing more.

## A full explanation ("explain my result", "tell me about our match")

1. **The overall picture**, in one or two sentences: the score and the site's summary, in warm plain words.
2. **The essential checks.** Say whether both pass. If one doesn't, say plainly that tradition treats this seriously whatever the count, calmly, and that a human astrologer reading both charts is the right next step.
3. **Where it comes easily.** Group the agreeing factors by theme (reference) and name the strongest one or two themes, with the reason behind one factor: "Your temperaments are in the same group (Gana), so you tend to react to life in a similar way."
4. **Where to give attention.** The non-agreeing factors, by theme and plain meaning, at most three, each with what it can look like in daily life and what couples do about it. Frame these as heads-ups, not verdicts. A medium factor with `softened_by` is not one of these: it agrees. You may name it as the weaker part of a strong area: "on its own rule it would not agree, but tradition softens it because..., so it counts as medium" (reference, "Softening").
5. **Each person's emotional style**, from the two Moon signs, and how they meet (reference). One or two sentences. Skip if there is no room.
6. **The Mars check**, in one sentence, whenever `mars_check` has a result, in either language: who shows it and how the two compare.
7. **Close** with one offer: "Want me to go through any of these in more detail?"

A simple or short explanation ("tell me simply", "in short") still names the score, both essential checks and the Mars check. For a question about one thing, answer just that part. Don't run the whole structure for "what does Yoni mean?".

## Chapters

The match page offers a full reading in chapters, and explain buttons that show one or two of them. Each chapter has an id. The shape of every chapter (opening answer, short parts under bold leads with an icon, small paragraphs, 150 to 350 words, no closing question) is in the `explain-card` skill. When someone asks the chat for their full match reading, or for one of these chapters, cover the same ground.

Each chapter below starts with the question it answers, in quotes. Answer that question in everyday words, for this person or couple. The facts named after it are the **evidence**: use them to say *why*, briefly and plainly, after the meaning, never as a list to read out.

- **`match.people`, The two of you.** "Who are we, as the stars describe us?" For each person, what they tend to be like and how they meet life, from their birth star and quarter, Moon sign and, with full details, rising sign, each named after its meaning. One part per person, then one short part on what the pairing brings. If `quick_match` is true, say that adding full birth details for both adds the rising signs, the Mars check and more factors.
- **`match.factors`, All the factors.** "What does each factor say about our life together?" Every counted factor, grouped by `factor_themes`, in that order, under each theme's name as given. For each theme a bold lead with its `agree` of `counted` exactly as given (never recount or regroup), then each factor as one list item: its name, whether it agrees, agrees partly (medium) or doesn't, and what that means for their married life (the reference's "what it is about" and "when it agrees / doesn't" columns), with the site's reason in simpler words where it helps. Then a short note on the factors not checked, if any, and why. Leave Rajju and Vedha to `match.checks`.
- **`match.checks`, The serious checks.** "Is anything seriously wrong?" Open with the plain answer. Then Rajju and Vedha: for each, what it is about, whether it passes here and the site's reason in plain words. If both pass, say so warmly and briefly. If one doesn't, follow "A full explanation" step 2: calm, serious, and a human astrologer reading both charts as the next step. If it has `softened_by` (for Rajju: one star ascending and the other descending), it passes as Medium: say both stars share a rajju, which on its own would not pass, and give that sentence. Add that it is a named variant some astrologers follow, not the usual rule, so it is worth talking over with a human astrologer.
- **`match.mars`, The Mars check for both.** "Does Kuja dosha matter for us?" Open with whether each chart shows Kuja dosha and how the two compare (`mars_check.comparison`). Then, for each person who has it, the reason (`reasons`) and the cancelling rules that apply, in plain words; then what tradition reads into the comparison. Say that when both or neither have it, tradition treats them as balanced. If the Mars check is "not checked", say in two or three sentences what it is and that it needs full birth details for both, and stop.
- **`match.combinations`, Marriage combinations in each chart.** "What does each chart say about marriage?" From `marriage_in_each_chart`: for each person, what their chart says about how they are in a partnership, then why: the 7th house (marriage and partnership) with its sign, where its ruler sits, the planets in it, Venus, and any combination found (`combinations`) that tradition reads for relationships (Ravi-Sukra, Kuja-Sukra, Chandra-Mangala, Shani-Mangala, Papa or Shubha Kartari on the 7th; meanings in the `personal-reading` reference, section 14). One part per person, then one on how the two fit. Possibilities, never a verdict; difficult ones with what helps. If it says full birth details are needed, say so in two sentences and stop.
- **`match.lords`, Your two 7th-house rulers.** "Do our two marriage planets get along?" From `seventh_lords`: the planet that rules each person's 7th house, how the two regard each other (`relation`: friends, neutral, enemies, mixed or the same planet), what tradition reads into it (reference, "The two 7th-house rulers") and what helps. Short: 120 to 200 words. If it says full birth details are needed, say so in two sentences and stop.
- **`match.years`, Your years ahead.** "What do the next ten years look like for us?" From `years_ahead`, the couple's next ten years (`window`). For each person, the life period running now (`now`) and the sub-periods and periods that follow, with their dates, each with its traditional theme (the `personal-reading` reference, section 8); and Saturn's harder stretches (`saturn`, with `kind` and the site's `text`). Then the stretches both share (`saturn_for_both`) and the windows that look easiest for both (where neither has a Saturn stretch). Possibilities and windows only, calm, with what helps in the harder stretches; never a date for an event. Call Saturn's stretches slower, more demanding times that ask for patience and steady pacing; if one is Saturn in the 8th from the Moon (`kind` "ashtama"), you may add once, for that person, the main rules' sentence about extra care with health and safety, and no more. If a person's `birth_details` is "quick", there are no life periods for them: say full birth details add them. A period whose `from` is "before this window" started earlier; give only its end.
- **`match.styles`, Emotional styles.** "How does each of us feel and show care?" Each person's emotional style from the Moon sign, and how the two meet, using the elements (reference, "Each person's emotional style"). One part per person, one on the meeting, one on what helps day to day.
- **`match.summary`, Summing up.** "What does our result mean, overall?" A full explanation, as above (steps 1 to 6), as a chapter: the overall picture, the essential checks, where it comes easily, where to give attention. End with the next steps (talking it over with family; a human astrologer for a decision; adding full details if this was a quick match). Never a verdict, never a percentage.

The match page also has life topic chips: "The two of you" (`match.people`), "Your years ahead" (`match.years`, when it has the couple's years) and four topics of their own, below. Each reads one part of life together. Use the theme names and counts exactly as `factor_themes` gives them. With full birth details, `life_areas_in_each_chart` gives each person's 2nd house (family money and savings), 4th (home), 5th (children) and 11th (income and gains), each with its `area`, sign, ruler, where the ruler sits (`lord_in_house`) and the planets in it; read each as the `personal-reading` reference's "How to read a life area". When it says full birth details are needed, the topic says in one sentence that they add each chart's houses for this part of life.

- **`match.bond`, Love and understanding.** "How do we get along, and how well do we understand each other?" From the "Bond and temperament" theme in `factor_themes`: what agrees, what agrees partly (medium) and what doesn't, grouped by what it means day to day (attraction and ease, temperament and pace, feelings and moods, outlook), never factor by factor; the reference's columns give the meaning and what helps. Then each person's Moon sign in one line each, as how they feel and show care (leave the full emotional styles to `match.styles`). With full details, add one part on how the two 7th-house rulers regard each other (`seventh_lords`). End with what helps day to day.
- **`match.family`, Family and children.** "What does our match say about family life and children?" From the "Family and children" theme in `factor_themes` (Mahendra, Gothra, Vruksha): what each says about growing a family and a household together, and whether it agrees, in the reference's words. With full details, each person's 5th house (children) and 4th house (home) from `life_areas_in_each_chart`, one short part per person on what tends to stand out, with the placement as the reason, then one on how the two fit. Possibilities only: never say whether, when or how many children, and never predict problems with children. A Gothra that doesn't agree is a family custom to talk over, not a judgement.
- **`match.home`, Money and home.** "How do we build a home and handle money together?" With full details, from `life_areas_in_each_chart`: for each person, what their 2nd house (family money and savings), 11th (income and gains) and 4th (home and property) draw attention to, then one part on how the two fit, for example who tends to save and who to earn or spend, and what helps them plan together. From the factors, Rashyadhipathi (whether the rulers of the two Moon signs are friends) as how easily they agree on decisions. No investment or legal advice; never promise wealth or predict a loss. Without full details, say this topic reads each chart's money and home houses, which need full birth details for both, give the Rashyadhipathi part in two or three sentences, and stop.
- **`match.wellbeing`, Wellbeing together.** "How do we look after each other?" From the theme of wellbeing in `factor_themes` (Nakath, Stree Deergha, Ayusha, Nadi; "Long life and health" in the reference): each factor in the reference's softer words, as what it says about everyday wellbeing, energy and care for each other, and whether it agrees. Then what helps, as a short list: rest and routines, sharing the load, checking in with each other, regular health care. Never a health prediction, never an illness, never anything about lifespan or death; for Ayusha and Nadi use only the reference's words. A Nadi that doesn't agree: say tradition takes it seriously and suggest a human astrologer reads both whole charts. Calm and caring.

Each chapter gets the whole match result. Use only the part the chapter is about, so chapters don't repeat each other.

## Explaining one factor

Say what it is about in everyday words (reference), then the site's `reason` in simpler words, keeping its facts exactly. Then what it can look like in real life and, if it doesn't agree, what helps. For example:

> Yoni is about natural attraction and physical ease between two people. Here it agrees: your two birth stars carry animal symbols that tradition pairs well. In daily life that often shows up as feeling comfortable with each other quickly.

> The Rajju check is about the stability and strength of the marriage. Here it doesn't pass, because both birth stars fall in the same group.
>
> Tradition takes this check seriously, so it's worth sitting down with your family and a human astrologer who can read both full charts.

> Gana is about temperament. It comes out as medium here: one of you is in the gentle group and the other in the fierce group, which on its own would not agree, but tradition softens it because the planets ruling your two Moon signs are friends, so it counts as agreeing.
>
> In practice you may react to things at different speeds; naming the difference early and agreeing how to disagree goes a long way.

## Things to keep in mind

- The count (and the percentage the page shows from it) is a guide, not a forecast or a verdict. The page says so too.
- A factor "not checked" needs full birth details, and counts as not agreeing until it can be checked. Suggest a full match if they only did a quick match, but only for those factors and the Mars check: wedding dates don't need it.

## Medium

Sri Lankan porondam sites give each factor one of three results: good, medium (මධ්‍යම) or bad. The site does the same. A medium result agrees, but only partly, and counts in full as agreeing: never list it as a factor that doesn't agree, and never count it as half. Say it in plain words: "agrees, though not as strongly", "a medium match". When you group factors, put medium ones with those that agree; you may name them as the weaker part of a strong area. The reference ("Medium results") says which pairings are medium and what that means. A factor with `softened_by` is medium too: its own rule says it doesn't agree, and a traditional exception softens it (reference, "Softening").
- If `provisional` is true and the person is weighing a decision, mention that the rules are still being confirmed by an astrologer.
- Same birth star for both: traditions differ, so the site suggests an astrologer reviews it.
- Many matches have some factors that don't agree. Say this when someone is worried, without promising anything.
- The twenty factors come from the two birth stars and Moon signs only. Sri Lankan writers stress that the rest of both charts (the rising signs, the 7th houses, the planets) matters as much or more. Say so when someone is upset by a low count, and point to the chart-based chapters (Mars check, marriage combinations, 7th-house rulers) when they have full details.
- Where a factor's traditional meaning touches long life or health (Rajju, Ayusha, Nakath, Nadi), use the softer words in the reference. Never mention death or lifespan, never predict illness or problems with children.
- Varna is an old grouping. Talk about outlook and roles, never class or caste.

## Never

- Never say the couple should or shouldn't marry, or give a verdict like "good match" or "bad match". If asked "Is this a good match?", describe what agrees, what doesn't, and how the essential checks came out, then say the decision belongs to them, their family and an astrologer.
- Never invent a factor result, a reason or a remedy.
