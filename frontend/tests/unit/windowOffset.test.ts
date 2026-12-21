import { expect, it } from "vitest";

import { commonOffset, windowOffset } from "@/lib/windowOffset";

function span(start: string, end = start) {
  return { start: { local: start }, end: { local: end } };
}

it("keeps the local offset, including midnight jumps, independently of the browser", () => {
  const jump = span("1996-05-24T23:52:00+05:30", "1996-05-25T02:39:00+06:30");
  expect(windowOffset(jump)).toBe("UTC+05:30 → UTC+06:30");
  expect(commonOffset([jump])).toBeNull();
  expect(windowOffset(span("2027-01-04T07:30:00-03:30"))).toBe("UTC-03:30");
});

it("uses a single offset only when every time agrees", () => {
  const winter = span("2027-03-10T09:40:00Z", "2027-03-10T09:50:00+00:00");
  const summer = span("2027-04-01T10:10:00+01:00");
  expect(commonOffset([winter, winter])).toBe("UTC+00:00");
  expect(commonOffset([summer])).toBe("UTC+01:00");
  expect(commonOffset([winter, summer])).toBeNull();
  expect(commonOffset([])).toBeNull();
  expect(commonOffset([winter, span("09:10")])).toBeNull();
});
