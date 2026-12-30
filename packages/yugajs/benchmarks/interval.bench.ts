import type { ConfigType, Dayjs, OpUnitType, PluginFunc } from "dayjs";
import { DateTime, Interval } from "luxon";
import { interval } from "yugajs/addons/interval";
import { describe, test } from "vitest";
import { read } from "../tests/shared/valid.js";
import { batch, compare, libraries } from "./libraries.js";

/**
 * The methods of dayjs-plugin-time-interval the benchmarks call.
 */
interface TimeInterval {
  includes(date: ConfigType, unit?: OpUnitType): boolean;
  overlaps(other: TimeInterval, unit?: OpUnitType): boolean;
  toISOString(): string;
}

// NOTE: Its ES module imports `dayjs/plugin/duration` without an extension, which Node.js can't
// resolve (Day.js has no `exports`), and so do its types. Its CommonJS build loads, with the same
// Day.js (`dayjs` is CommonJS), and the types it adds are declared here.
// NOTE: `module.createRequire` is typed here, the project doesn't load Node.js's types.
const { createRequire } = (<
  typeof globalThis & {
    process: {
      getBuiltinModule(id: "node:module"): {
        createRequire(from: string): (id: string) => { default: PluginFunc };
      };
    };
  }
>globalThis).process.getBuiltinModule("node:module");
const require = createRequire(import.meta.url);
const timeInterval = require("dayjs-plugin-time-interval").default;
const { yuga: base } = libraries;
// NOTE: Bound once, an import is a getter (see `libraries`), read on every call of a benchmarked
// function.
const LuxonDateTime = DateTime;
const LuxonInterval = Interval;
const dayjs = <
  typeof libraries.dayjs & {
    timeInterval(config: string | { start: ConfigType; end: ConfigType }): TimeInterval;
  }
>libraries.dayjs;

const yuga = base.with(interval);
dayjs.extend(timeInterval);

// NOTE: dayjs-plugin-time-interval (the plugin's inspiration) only where it has the method: it has
// no set operations, counting, splitting or ranges.
describe("Interval", () => {
  const start = "2024-05-15T10:00:00Z";
  const end = "2024-08-15T10:00:00Z";
  const yugaInterval = read(yuga.interval(start, end));
  const luxonInterval = LuxonInterval.fromDateTimes(
    LuxonDateTime.fromISO(start),
    LuxonDateTime.fromISO(end)
  );
  const yugaOther = read(yuga.interval("2024-06-01T00:00:00Z", "2024-09-01T00:00:00Z"));
  const luxonOther = LuxonInterval.fromISO("2024-06-01T00:00:00Z/2024-09-01T00:00:00Z");
  const yugaDate = read(yuga("2024-06-15T00:00:00Z"));
  const luxonDate = LuxonDateTime.fromISO("2024-06-15T00:00:00Z");
  const dayjsInterval = dayjs.timeInterval({ start, end });
  const dayjsOther = dayjs.timeInterval("2024-06-01T00:00:00Z/2024-09-01T00:00:00Z");
  const dayjsDate = dayjs("2024-06-15T00:00:00Z");
  const dayjsEnd: Dayjs = dayjs(end);
  const yugaList = Array.from({ length: 50 }, (_, index) =>
    read(read(yugaInterval.start.add(index * 3, "day")).add(index, "hour"))
  ).map((from) => read(yuga.interval(from, from.add(4, "day"))));
  const luxonList = yugaList.map((value) =>
    LuxonInterval.fromDateTimes(
      LuxonDateTime.fromMillis(+value.start),
      LuxonDateTime.fromMillis(+value.end)
    )
  );

  test(
    "from two instances",
    compare({
      yugajs: () => read(yuga.interval(yugaDate, yugaInterval.end)),
      luxon: () => LuxonInterval.fromDateTimes(luxonDate, luxonInterval.end!),
      "dayjs-plugin-time-interval": () => dayjs.timeInterval({ start: dayjsDate, end: dayjsEnd }),
    })
  );

  // NOTE: dayjs-plugin-time-interval reads only `start/end`, not the durations.
  test(
    "from an ISO string of two dates",
    compare({
      yugajs: () => read(yuga.interval("2024-05-15T10:00:00Z/2024-06-15T10:00:00Z")),
      luxon: () => LuxonInterval.fromISO("2024-05-15T10:00:00Z/2024-06-15T10:00:00Z"),
      "dayjs-plugin-time-interval": () =>
        dayjs.timeInterval("2024-05-15T10:00:00Z/2024-06-15T10:00:00Z"),
    })
  );

  test(
    "from an ISO string with a duration",
    compare({
      yugajs: () => read(yuga.interval("2024-05-15T10:00:00Z/P1M2DT3H")),
      luxon: () => LuxonInterval.fromISO("2024-05-15T10:00:00Z/P1M2DT3H"),
    })
  );

  test(
    "contains (×100)",
    batch({
      yugajs: () => yugaInterval.contains(yugaDate),
      luxon: () => luxonInterval.contains(luxonDate),
      "dayjs-plugin-time-interval": () => dayjsInterval.includes(dayjsDate),
    })
  );

  test(
    "overlaps (×100)",
    batch({
      yugajs: () => yugaInterval.overlaps(yugaOther),
      luxon: () => luxonInterval.overlaps(luxonOther),
      "dayjs-plugin-time-interval": () => dayjsInterval.overlaps(dayjsOther),
    })
  );

  test(
    "overlaps by day (×100)",
    batch({
      yugajs: () => yugaInterval.overlaps(yugaOther, "day"),
      "dayjs-plugin-time-interval": () => dayjsInterval.overlaps(dayjsOther, "day"),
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
      luxon: () => LuxonInterval.merge(luxonList),
    })
  );

  test(
    "xor 50",
    compare({
      yugajs: () => yuga.interval.xor(yugaList),
      luxon: () => LuxonInterval.xor(luxonList),
    })
  );

  test(
    "toISOString (×100)",
    batch({
      yugajs: () => yugaInterval.toISOString(),
      luxon: () => luxonInterval.toISO(),
      "dayjs-plugin-time-interval": () => dayjsInterval.toISOString(),
    })
  );

  // NOTE: Luxon's `toLocaleString` is the same `Intl.DateTimeFormat#formatRange`.
  test(
    "formatRange",
    compare({
      yugajs: () => yugaInterval.formatRange(),
      luxon: () => luxonInterval.toLocaleString(LuxonDateTime.DATE_MED),
    })
  );
});
