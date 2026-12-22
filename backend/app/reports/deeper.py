"""The deeper checks (docs/25) as the paid porondam PDF prints them: one block per check, each a
title, a grade, a lead, rows of facts and sentences, all in the report's language. The words are
the label file's `marriage` part, the same the page shows (components/porondam/DeeperChecks.tsx).
"""

import datetime as dt
from typing import Any

from app.api.marriage import DeeperOut, HouseOut
from app.explain.labels import Lang
from app.reports.format import format_date

GRADE_PILL = {"good": "pill-pass", "medium": "pill-medium", "attention": "pill-fail"}


def deeper_blocks(
    deeper: DeeperOut, table: dict[str, Any], names: tuple[str, str], lang: Lang
) -> dict[str, Any]:
    """The deeper checks section of the paid PDF."""
    m = table["marriage"]
    bride, groom = names

    def planet(key: str) -> str:
        return str(table["planet"].get(key, {}).get("name", key))

    def sign(key: str) -> str:
        return str(table["rashi"].get(key, {}).get("name", key))

    def nth(n: int) -> str:
        return str(table["house"][n - 1])

    def day(value: dt.date) -> str:
        return format_date(value, lang)

    def house_line(h: HouseOut) -> str:
        line = m["house_row"].format(
            sign=sign(h.sign), lord=planet(h.lord), lord_house=nth(h.lord_house)
        )
        extra = (
            m["planets_in"].format(planets=", ".join(planet(p) for p in h.planets))
            if h.planets
            else m["no_planets"]
        )
        return f"{line} {extra}"

    def in_house(s: str, house: int) -> str:
        return str(m["navamsha"]["in_house"].format(sign=s, house=nth(house)))

    def window(start: dt.date, end: dt.date) -> str:
        return str(m["good_years"]["window"].format(**{"from": day(start), "to": day(end)}))

    def block(id_: str, title: str, lead: str, grade: str | None = None) -> dict[str, Any]:
        return {
            "id": id_,
            "title": title,
            "lead": lead,
            "grade": m["grade"][grade] if grade else None,
            "pill": GRADE_PILL.get(grade or "", ""),
            "rows": [],
            "lines": [],
            "headline": "",
            "name_width": "30%",
        }

    blocks: list[dict[str, Any]] = []

    ak = deeper.ashtakoota
    b = block("ashtakoota", m["ashtakoota"]["title"], m["ashtakoota"]["lead"], ak.grade)
    if ak.possible_totals:
        b["grade"] = m["ashtakoota"]["estimate"].format(grade=b["grade"])
        b["lead"] = m["ashtakoota"]["uncertain"].format(
            totals=", ".join(_number(t) for t in ak.possible_totals)
        )
    b["rows"] = [
        (
            f"{m['koota'][k.id]['name']} · {m['koota'][k.id]['meaning']}",
            m["ashtakoota"]["points"].format(points=_number(k.points), out_of=k.out_of),
        )
        for k in ak.kootas
    ]
    b["headline"] = m["ashtakoota"]["total"].format(total=_number(ak.total))
    ashtakoota_grade = b["grade"]
    b["name_width"] = "70%"
    b["lines"] = [m["ashtakoota"]["enough"], m["ashtakoota"]["differs"]]
    blocks.append(b)

    if deeper.papa_samya:
        papa = deeper.papa_samya
        b = block("papa_samya", m["papa"]["title"], m["papa"]["lead"], papa.grade)
        for name, one in ((bride, papa.bride), (groom, papa.groom)):
            details = "; ".join(
                m["papa"]["row"].format(
                    planet=planet(x.planet),
                    house=nth(x.house),
                    point=m["point"].get(x.point, x.point),
                )
                for x in one.points
            )
            total = m["papa"]["total"].format(total=_number(one.total))
            b["rows"].append((name, f"{total}. {details or m['papa']['none']}"))
        b["lines"] = [m["papa"][papa.grade]]
        blocks.append(b)

    if deeper.naga:
        naga = deeper.naga
        b = block("naga", m["naga"]["title"], m["naga"]["lead"], naga.grade)
        for name, person in ((bride, naga.bride), (groom, naga.groom)):
            status = (
                m["naga"]["absent"]
                if not person.present
                else m["naga"]["reduced"]
                if person.reduced
                else m["naga"]["present"]
            )
            node_rows = [
                m["naga"]["row"].format(
                    node=planet(x.node), house=nth(x.house), point=m["point"].get(x.point, x.point)
                )
                for x in person.points
            ]
            if person.present:
                node_rows += [
                    m["naga"]["cancel"].get(c.id, c.id) for c in person.cancellations if c.applies
                ]
            b["rows"].append((name, "; ".join([status, *node_rows])))
        both_have = naga.bride.present and naga.groom.present
        b["lines"] = [
            m["naga"]["both"]
            if both_have
            else m["naga"]["bride_only"]
            if naga.bride.present
            else m["naga"]["groom_only"]
            if naga.groom.present
            else m["naga"]["neither"]
        ]
        blocks.append(b)

    if deeper.lagna:
        lagna = deeper.lagna
        b = block("lagna", m["lagna"]["title"], m["lagna"]["lead"], lagna.grade)
        b["rows"] = [(bride, sign(lagna.bride)), (groom, sign(lagna.groom))]
        b["lines"] = [
            m["lagna"]["row"].format(
                count=nth(lagna.count), back=nth(lagna.back), lords=m["relation"][lagna.lords]
            ),
            m["lagna"][lagna.by_count],
            *([m["lagna"]["softened"]] if lagna.softened else []),
        ]
        blocks.append(b)

    if deeper.navamsha:
        nav = deeper.navamsha
        b = block("navamsha", m["navamsha"]["title"], m["navamsha"]["lead"], nav.pair.grade)
        n = m["navamsha"]
        for name, chart in ((bride, nav.bride), (groom, nav.groom)):
            ruler = in_house(planet(chart.seventh_lord), chart.seventh_lord_house)
            b["rows"].append(
                (
                    name,
                    "; ".join(
                        [
                            f"{n['lagna']}: {sign(chart.lagna)}",
                            f"{n['seventh']}: {sign(chart.seventh)}",
                            f"{n['seventh_lord']}: {ruler}",
                            f"{n['venus']}: {in_house(sign(chart.venus), chart.venus_house)}",
                            f"{n['jupiter']}: {in_house(sign(chart.jupiter), chart.jupiter_house)}",
                            f"{n['moon']}: {sign(chart.moon)}",
                        ]
                    ),
                )
            )
        pair = nav.pair
        b["lines"] = [
            n["pair"].format(
                count=nth(pair.count), back=nth(pair.back), lords=m["relation"][pair.lords]
            ),
            *([n["moons"].format(relation=m["relation"][pair.softener])] if pair.softener else []),
            n[pair.by_count],
            *([n["softened"]] if pair.softened else []),
        ]
        blocks.append(b)

    if deeper.talking:
        t = m["talking"]
        b = block("talking", t["title"], t["lead"])
        for name, talk in ((bride, deeper.talking.bride), (groom, deeper.talking.groom)):
            mercury = in_house(sign(talk.mercury_sign), talk.mercury_house)
            b["rows"].append(
                (name, f"{t['mercury']}: {mercury}. {t['third']}: {house_line(talk.third)}")
            )
        blocks.append(b)

    if deeper.children:
        c = m["children"]
        b = block("children", c["title"], c["lead"])
        for name, kid in ((bride, deeper.children.bride), (groom, deeper.children.groom)):
            jupiter = in_house(sign(kid.jupiter_sign), kid.jupiter_house)
            d7_lagna = c["ruled_by"].format(sign=sign(kid.d7_lagna), lord=planet(kid.d7_lagna_lord))
            d7_fifth = c["ruled_by"].format(sign=sign(kid.d7_fifth), lord=planet(kid.d7_fifth_lord))
            d7_jupiter = in_house(sign(kid.d7_jupiter), kid.d7_jupiter_house)
            b["rows"].append(
                (
                    name,
                    " ".join(
                        [
                            f"{c['fifth']}: {house_line(kid.fifth)}",
                            f"{c['jupiter']}: {jupiter}.",
                            f"{c['d7_lagna']}: {d7_lagna}.",
                            f"{c['d7_fifth']}: {d7_fifth}.",
                            f"{c['d7_jupiter']}: {d7_jupiter}.",
                        ]
                    ),
                )
            )
        blocks.append(b)

    if deeper.career:
        c = m["career"]
        b = block("career", c["title"], c["lead"])
        for name, rows in ((bride, deeper.career.bride), (groom, deeper.career.groom)):
            b["rows"].append(
                (
                    name,
                    " ".join(
                        f"{c['house'].get(str(h.house), nth(h.house))}: {house_line(h)}"
                        for h in rows
                    ),
                )
            )
        blocks.append(b)

    if deeper.sandhi is not None:
        s = m["sandhi"]
        b = block("sandhi", s["title"], s["lead"])
        for x in deeper.sandhi:
            tier = s["strong"] if x.strong else s["mild"]
            b["rows"].append(
                (
                    tier,
                    "; ".join(
                        [
                            s["row"].format(
                                name=bride,
                                **{"from": planet(x.bride_from)},
                                to=planet(x.bride_to),
                                date=day(x.bride_change),
                            ),
                            s["row"].format(
                                name=groom,
                                **{"from": planet(x.groom_from)},
                                to=planet(x.groom_to),
                                date=day(x.groom_change),
                            ),
                            s["gap"].format(days=x.gap_days),
                        ]
                    ),
                )
            )
        if not deeper.sandhi:
            b["lines"] = [s["none"]]
        blocks.append(b)

    if deeper.good_years:
        g = m["good_years"]
        good = deeper.good_years
        b = block("good_years", g["title"], g["lead"])
        b["rows"].append(
            (g["both"], "; ".join(window(w.start, w.end) for w in good.both) or g["none"])
        )
        for name, lords, own in (
            (bride, good.bride_lords, good.bride),
            (groom, good.groom_lords, good.groom),
        ):
            spans = "; ".join(window(w.start, w.end) for w in own) or g["none_own"]
            b["rows"].append(
                (name, f"{g['lords'].format(lords=', '.join(planet(p) for p in lords))}. {spans}")
            )
        blocks.append(b)

    glance = [
        {
            "name": m["glance"]["row"].get(row.id, row.id),
            "grade": ashtakoota_grade
            if row.id == "ashtakoota"
            else (m["grade"][row.grade] if row.checked and row.grade else m["needs_full"]),
            "pill": GRADE_PILL.get(row.grade or "", "pill-off") if row.checked else "pill-off",
        }
        for row in deeper.glance
    ]
    return {
        "title": m["title"],
        "lead": m["lead"],
        "reference_only": m["reference_only"],
        "provisional": m["provisional"] if deeper.provisional else "",
        "needs_full": "" if deeper.full else m["needs_full"],
        "glance_title": m["glance"]["title"],
        "glance": glance,
        "blocks": blocks,
        "observances": m["observances"],
    }


def _number(value: float) -> str:
    """3.0 as 3, 3.75 as 3.75."""
    return f"{value:g}"
