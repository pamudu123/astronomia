/**
 * The Moon on the night of a birth date, worked out in the browser from the date alone, so the
 * birth form can show it before the time and place are given. Mean-orbit formulas: the phase is
 * right to within a few hours and the Moon's place to within a degree or two, so near the edge of
 * a star the next star may be named. The chart from the backend stays the exact answer.
 */

export type MoonPhase =
  | "new"
  | "waxingCrescent"
  | "firstQuarter"
  | "waxingGibbous"
  | "full"
  | "waningGibbous"
  | "lastQuarter"
  | "waningCrescent";

export type MoonOnDate = {
  /** Days since the last new moon, 0 to 29.53. */
  age: number;
  phase: MoonPhase;
  /** How much of the face is lit, 0 to 100. */
  lit: number;
  /** The Moon's birth star, 0 (Ashwini) to 26 (Revati). */
  star: number;
};

const SYNODIC_MONTH = 29.530588;
/** A new moon: 6 January 2000, 18:14 UT, as days from J2000. */
const NEW_MOON = 5.2597;

/** Where each phase ends, in days of the Moon's age. */
const PHASE_ENDS: [number, MoonPhase][] = [
  [1.85, "new"],
  [5.54, "waxingCrescent"],
  [9.23, "firstQuarter"],
  [12.92, "waxingGibbous"],
  [16.61, "full"],
  [20.3, "waningGibbous"],
  [23.99, "lastQuarter"],
  [27.68, "waningCrescent"],
  [Infinity, "new"],
];

const mod = (value: number, by: number) => ((value % by) + by) % by;

/** The Moon at noon in Sri Lanka (06:30 UT) on a date written YYYY-MM-DD, or null for no date. */
export function moonOnDate(date: string): MoonOnDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const days = (Date.UTC(year, month - 1, day, 6, 30) - Date.UTC(2000, 0, 1, 12, 0)) / 86_400_000;

  const age = mod(days - NEW_MOON, SYNODIC_MONTH);
  const angle = (age / SYNODIC_MONTH) * 2 * Math.PI;
  const phase = PHASE_ENDS.find(([end]) => age < end)![1];

  // Mean longitude plus the largest correction, then the Lahiri ayanamsa for the sidereal place.
  const rad = Math.PI / 180;
  const meanLongitude = 218.316 + 13.176396 * days;
  const meanAnomaly = 134.963 + 13.064993 * days;
  const tropical = meanLongitude + 6.289 * Math.sin(meanAnomaly * rad);
  const sidereal = mod(tropical - (23.853 + (days / 365.25) * 0.01397), 360);

  return {
    age,
    phase,
    lit: Math.round(((1 - Math.cos(angle)) / 2) * 100),
    star: Math.min(26, Math.floor(sidereal / (360 / 27))),
  };
}

/**
 * The dark part of the Moon as an SVG path, for a disc of radius r at (cx, cy): the Moon's own
 * edge on the dark side, then the line between light and dark back to the top.
 */
export function moonShadow(age: number, cx: number, cy: number, r: number): string {
  const angle = (age / SYNODIC_MONTH) * 2 * Math.PI;
  const waxing = angle < Math.PI;
  // Waxing, the right side is lit and the shadow takes the left edge; waning, the other way.
  const edgeSweep = waxing ? 0 : 1;
  // The line between light and dark bows right in a waxing crescent and a waning gibbous.
  const bowsRight = waxing ? angle < Math.PI / 2 : angle < 1.5 * Math.PI;
  const lineSweep = bowsRight ? 0 : 1;
  const rx = Math.abs(Math.cos(angle)) * r;
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  return `M${top}A${r} ${r} 0 0 ${edgeSweep} ${bottom}A${rx.toFixed(2)} ${r} 0 0 ${lineSweep} ${top}Z`;
}
