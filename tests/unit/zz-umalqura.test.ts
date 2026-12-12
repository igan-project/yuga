import { calendarSystems } from "@/extension/calendar-systems/index.js";
import { customParseFormat } from "@/extension/custom-parse-format/index.js";
import { dayOfYear } from "@/extension/day-of-year/index.js";
import { isLeapYear } from "@/extension/is-leap-year/index.js";
import { localizedFormat } from "@/extension/localized-format/index.js";
import { preciseDiff } from "@/extension/precise-diff/index.js";
import { relativeTime } from "@/extension/relative-time/index.js";
import { yuga } from "@/index.js";
import { expect, it } from "vitest";

yuga.extend(dayOfYear);
yuga.extend(isLeapYear);
yuga.extend(localizedFormat);
yuga.extend(customParseFormat);
yuga.extend(calendarSystems);
yuga.extend(relativeTime);
yuga.extend(preciseDiff);

it("times umalqura", { timeout: 300_000 }, () => {
  const units = ["year", "quarter", "month", "week", "isoWeek", "day", "date", "hour"] as const;
  const proto = Object.getPrototypeOf(yuga());
  const methods = Object.getOwnPropertyNames(proto).filter(
    (name) =>
      name !== "constructor" &&
      typeof Object.getOwnPropertyDescriptor(proto, name)!.value === "function"
  );
  const argumentSets: unknown[][] = [
    [],
    [1],
    [-1],
    [0],
    [13],
    [400],
    [1n],
    ...units.map((unit) => [unit]),
    ...units.flatMap((unit) => [
      [1, unit],
      [-100, unit],
      [yuga(), unit],
      [yuga(), unit, true],
    ]),
    ["MMMM MMM Do dddd YYYY YY Q LLLL l N NN NNNN yyyy w W gggg GGGG"],
  ];
  const raw = performance.now();
  const dtf = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", {
    timeZone: "UTC",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  });
  const parts = dtf.formatToParts(8.64e15);
  const rawMs = performance.now() - raw;
  console.log(
    JSON.stringify({
      ua: navigator.userAgent,
      cal: dtf.resolvedOptions().calendar,
      parts: parts.map((p) => p.value).join(""),
      rawMs,
    })
  );
  const slow: string[] = [];
  const per: Record<string, number> = {};
  const instance = yuga(8.64e15).withCalendar("islamic-umalqura");
  const all = performance.now();
  for (const method of methods)
    for (const args of argumentSets) {
      const at = performance.now();
      try {
        (<(...a: unknown[]) => unknown>(<never>instance)[method])(...args);
      } catch {}
      const ms = performance.now() - at;
      per[method] = (per[method] ?? 0) + ms;
      if (ms > 50) slow.push(`${method}(${args.map(String)}) ${Math.round(ms)}`);
    }
  const top = Object.entries(per)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([k, v]) => `${k} ${Math.round(v)}`);
  console.log(
    JSON.stringify({ total: Math.round(performance.now() - all), slow: slow.slice(0, 40), top })
  );
  expect(1).toBe(1);
});
