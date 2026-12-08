import { DateTime, Interval } from "luxon";
// NOTE: The source, not the package path: the types of `dist` would declare the plugin twice. It
// imports `yugajs` (the built bundle here), the same instance as `libraries`.
import { interval } from "../src/plugin/interval/index.js";
import { describe, test } from "vitest";
import { batch, compare, libraries } from "./libraries.js";

const { yuga } = libraries;

yuga.plug(interval);

// NOTE: dayjs-plugin-time-interval isn't a dependency, Luxon's `Interval` is the one to compare with
// (Day.js has no interval of its own).
describe("Interval", () => {
  const start = "2024-05-15T10:00:00Z";
  const end = "2024-08-15T10:00:00Z";
  const yugaInterval = yuga.interval(start, end);
  const luxonInterval = Interval.fromDateTimes(DateTime.fromISO(start), DateTime.fromISO(end));
  const yugaOther = yuga.interval("2024-06-01T00:00:00Z", "2024-09-01T00:00:00Z");
  const luxonOther = Interval.fromISO("2024-06-01T00:00:00Z/2024-09-01T00:00:00Z");
  const yugaDate = yuga("2024-06-15T00:00:00Z");
  const luxonDate = DateTime.fromISO("2024-06-15T00:00:00Z");
  const yugaList = Array.from({ length: 50 }, (_, index) =>
    yugaInterval.start.add(index * 3, "day").add(index, "hour")
  ).map((from) => yuga.interval(from, from.add(4, "day")));
  const luxonList = yugaList.map((value) =>
    Interval.fromDateTimes(DateTime.fromMillis(+value.start), DateTime.fromMillis(+value.end))
  );

  test(
    "from two instances",
    compare({
      yugajs: () => yuga.interval(yugaDate, yugaInterval.end),
      luxon: () => Interval.fromDateTimes(luxonDate, luxonInterval.end!),
    })
  );

  test(
    "from an ISO string",
    compare({
      yugajs: () => yuga.interval("2024-05-15T10:00:00Z/P1M2DT3H"),
      luxon: () => Interval.fromISO("2024-05-15T10:00:00Z/P1M2DT3H"),
    })
  );

  test(
    "contains (×100)",
    batch({
      yugajs: () => yugaInterval.contains(yugaDate),
      luxon: () => luxonInterval.contains(luxonDate),
    })
  );

  test(
    "overlaps (×100)",
    batch({
      yugajs: () => yugaInterval.overlaps(yugaOther),
      luxon: () => luxonInterval.overlaps(luxonOther),
    })
  );

  test(
    "intersection",
    compare({
      yugajs: () => yugaInterval.intersection(yugaOther),
      luxon: () => luxonInterval.intersection(luxonOther),
    })
  );

  test(
    "count months",
    compare({
      yugajs: () => yugaInterval.count("month"),
      luxon: () => luxonInterval.count("months"),
    })
  );

  test(
    "splitBy 1 day",
    compare({
      yugajs: () => yugaInterval.splitBy(1, "day"),
      luxon: () => luxonInterval.splitBy({ days: 1 }),
    })
  );

  test(
    "merge 50",
    compare({
      yugajs: () => yuga.interval.merge(yugaList),
      luxon: () => Interval.merge(luxonList),
    })
  );

  test(
    "xor 50",
    compare({
      yugajs: () => yuga.interval.xor(yugaList),
      luxon: () => Interval.xor(luxonList),
    })
  );

  test(
    "toISOString (×100)",
    batch({
      yugajs: () => yugaInterval.toISOString(),
      luxon: () => luxonInterval.toISO(),
    })
  );

  // NOTE: Luxon's `toLocaleString` is the same `Intl.DateTimeFormat#formatRange`.
  test(
    "formatRange",
    compare({
      yugajs: () => yugaInterval.formatRange(),
      luxon: () => luxonInterval.toLocaleString(DateTime.DATE_MED),
    })
  );
});
