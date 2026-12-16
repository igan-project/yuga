import { test } from "vitest";
import { yuga } from "yugajs";
import { interval } from "yugajs/plugin/interval";

yuga.plug(interval);

const start = yuga("2024-05-15");
const span: yuga.Duration = yuga.duration({ hours: 2 });
const objects: yuga.IntervalObject[] = [
  { start, end: "2024-05-16" },
  { start: "2024-05-15", duration: { hours: 2 } },
  { start: new Date(), duration: "PT2H" },
  { duration: span, end: start },
  { duration: Temporal.Duration.from({ days: 1 }), end: 0 },
];

export const intervals: yuga.Interval[] = [
  yuga.interval(start, "2024-05-16"),
  yuga.interval(new Date(), Temporal.Now.instant()),
  yuga.interval("2024-05-15T10:00Z/PT2H"),
  yuga.interval({ start, duration: span }),
  ...objects.map((object) => yuga.interval(object)),
];

const value = intervals[0]!;
const other = intervals[1]!;

export const ends: yuga.Yuga[] = [value.start, value.end];
export const numbers: number[] = [
  value.length(),
  value.length("hours", true),
  value.count(),
  value.count("isoWeek"),
];
export const lengthAsDuration: yuga.Duration = value.duration();
export const flags: boolean[] = [
  value.isValid(),
  value.isEmpty(),
  value.contains("2024-05-15T12:00"),
  value.contains(start, "day"),
  value.isBefore(new Date()),
  value.isAfter(0),
  value.overlaps(other),
  value.overlaps(other, "isoWeek"),
  value.abuts(other),
  value.engulfs(other),
  value.isSame(other, "month"),
  yuga.isInterval(value),
];
export const combined: (yuga.Interval | null)[] = [value.intersection(other), value.union(other)];
export const lists: yuga.Interval[][] = [
  value.difference(),
  value.difference(other, other),
  yuga.interval.merge(intervals),
  yuga.interval.xor([value, other]),
  value.splitBy(1, "month"),
  value.splitBy({ hours: 1 }),
  value.splitBy("PT1H"),
  value.splitBy(span),
  value.splitAt("2024-05-15T12:00", start),
  value.divideEqually(3),
];
export const moments: yuga.Yuga[] = [
  ...value.iterate(1, "hour"),
  ...value.iterate({ minutes: 30 }),
];
export const changed: yuga.Interval[] = [
  value.withStart("2024-05-14"),
  value.withStart((instance) => instance.subtract(1, "day")),
  value.withEnd((instance) => instance.add(span)),
  value.tz("Asia/Tokyo"),
  value.tz("Asia/Tokyo", true),
  value.utc(),
  value.local(true),
  value.locale("fr"),
];
export const strings: string[] = [
  value.tz(),
  value.locale(),
  value.toISOString(),
  value.toString(),
  value.format(),
  value.format("YYYY-MM-DD", " to "),
  value.formatRange(),
  value.formatRange({ dateStyle: "long" }),
];
export const json: string | null = value.toJSON();

const unknown: unknown = value;

if (yuga.isInterval(unknown)) {
  unknown.start.format();
}

// @ts-expect-error a duration needs the object form
yuga.interval(start, { hours: 2 });
// @ts-expect-error an object needs two of start, end and duration
yuga.interval({ start });
// @ts-expect-error the ends are read only
value.start = start;
// @ts-expect-error `divideEqually` takes a number of parts
value.divideEqually("3");

// `isValid()` narrows: the ends are valid instances and `toJSON` isn't `null`.
export const checkedJson: string | undefined = value.isValid() ? value.toJSON() : undefined;
export const checkedStart: Temporal.ZonedDateTime | undefined = value.isValid()
  ? value.start.toTemporal()
  : undefined;
// @ts-expect-error -- Without the check the start can be invalid.
export const uncheckedStart: Temporal.ZonedDateTime = value.start.toTemporal();

// @ts-expect-error -- The interval plugin alone has no `yuga.recurrence`, it is yugajs/plugin/recurrence's.
yuga.recurrence("FREQ=DAILY");

test("plugin/interval types", () => {});
