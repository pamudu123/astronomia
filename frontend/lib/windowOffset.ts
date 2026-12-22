/** Use the offsets recorded with each instant. The browser may be in another zone. */
type Window = { start: { local: string }; end: { local: string } };

function offset(iso: string) {
  const suffix = iso?.match(/(Z|[+-]\d\d:\d\d(?::\d\d)?)$/)?.[0];
  if (!suffix) return null;
  return suffix === "Z" ? "UTC+00:00" : "UTC" + suffix;
}

/** Also show a change of clocks during a single window. */
export function windowOffset({ start, end }: Window): string | null {
  const first = offset(start.local);
  const last = offset(end.local);
  if (!first || !last) return null;
  return first === last ? first : first + " → " + last;
}

/** A single heading can describe all dates only when all the offsets agree. */
export function commonOffset(windows: Window[]): string | null {
  const times = new Set(windows.flatMap(({ start, end }) => [offset(start.local), offset(end.local)]));
  return times.size === 1 ? times.values().next().value ?? null : null;
}
