import { zoneNames } from "@/addons/zone-names/index.js";
import { yuga as base } from "@/index.js";
import { minMax } from "@/addons/min-max/index.js";
import dayjs from "dayjs";
import dayjsMinMax from "dayjs/plugin/minMax.js";
import moment from "moment";
import { describe, expect, it, onTestFinished } from "vitest";
import { valid } from "../shared/valid.js";

const yuga = valid(base.with(minMax, zoneNames));
dayjs.extend(dayjsMinMax);

const values = [
  "2024-03-10 12:00",
  "2023-01-01 00:00",
  "2025-07-04 09:30",
  "2024-03-10 12:00",
  "2022-12-31 23:59",
];
const invalid = "invalid";

const toYuga = (list: string[]) => list.map((value) => yuga(value));
const toDayjs = (list: string[]) => list.map((value) => dayjs(value));
const time = (instance: { valueOf(): number } | null) => instance?.valueOf() ?? null;

describe("min / max against Day.js minMax", () => {
  const lists = [
    values,
    values.slice(0, 1),
    values.slice(0, 2),
    [...values, invalid],
    [invalid, ...values],
    [values[0]!, invalid, values[1]!, invalid, values[2]!],
    [invalid],
    [invalid, invalid],
  ];

  for (const method of ["min", "max"] as const) {
    describe(`${method}`, () => {
      it.each(lists.map((list) => [list.join(" | "), list] as const))(
        "spread and array: %s",
        (_, list) => {
          expect(time(yuga[method](...toYuga(list)))).toBe(time(dayjs[method](...toDayjs(list))));
          expect(time(yuga[method](toYuga(list)))).toBe(time(dayjs[method](toDayjs(list))));
        }
      );

      it("should return null with no input", () => {
        expect(yuga[method]()).toBeNull();
        expect(yuga[method]([])).toBeNull();
        expect(dayjs[method]()).toBeNull();
        expect(dayjs[method]([])).toBeNull();
      });

      it("should return the same object, the first one on ties", () => {
        const [a, b, c, d] = toYuga(values);

        expect(yuga[method](a, b, c, d)).toBe(method === "min" ? b : c);
        expect(yuga[method](a, d)).toBe(a);
        expect(yuga[method]([d!, a!])).toBe(d);
        expect(yuga[method](a)).toBe(a);
      });

      it("should return an invalid instance when any input is invalid", () => {
        const bad = yuga(invalid);
        const [a, b] = toYuga(values);

        expect(yuga[method](a, bad, b)).toBe(bad);
        expect(yuga[method](bad, a, b)).toBe(bad);
        expect(yuga[method](a, b, bad)).toBe(bad);
        expect(yuga[method]([a!, bad, b!])!.isValid()).toBe(false);
        expect(yuga[method](null)!.isValid()).toBe(false);
      });
    });
  }

  it("should match Moment.js", () => {
    // NOTE: Moment.js falls back to `Date` for these, and warns about it once. The fallback is what
    // the test compares against, the warning is only noise.
    const { suppressDeprecationWarnings } = moment;

    moment.suppressDeprecationWarnings = true;
    onTestFinished(() => {
      moment.suppressDeprecationWarnings = suppressDeprecationWarnings;
    });

    const list = values.slice(0, 3);
    const moments = list.map((value) => moment(value));

    expect(yuga.min(...toYuga(list))!.valueOf()).toBe(moment.min(moments).valueOf());
    expect(yuga.max(...toYuga(list))!.valueOf()).toBe(moment.max(moments).valueOf());
    expect(yuga.max(toYuga([...list, invalid]))!.isValid()).toBe(
      moment.max([...moments, moment(invalid)]).isValid()
    );
  });

  it("should accept parsables like the same instances", () => {
    const date = new Date(2024, 5, 1);
    const parsables = ["2024-01-01", date, 1_000_000_000_000, yuga("2023-05-05")];
    const instances = parsables.map((value) => yuga(value));

    expect(yuga.min(...parsables)!.valueOf()).toBe(yuga.min(...instances)!.valueOf());
    expect(yuga.max(parsables)!.valueOf()).toBe(yuga.max(instances)!.valueOf());
    expect(yuga.median(...parsables)!.valueOf()).toBe(yuga.median(instances)!.valueOf());
    expect(yuga.max("2024-01-01", date)!.valueOf()).toBe(+date);
  });

  it("should read an array followed by more arguments as one invalid argument", () => {
    const a = yuga("2024-01-01");
    const b = yuga("2025-01-01");

    expect(yuga.max(<never>[a], b)!.isValid()).toBe(false);
  });
});

describe("median", () => {
  const sorted = ["2020-01-01", "2021-01-01", "2022-01-01", "2023-01-01", "2024-01-01"];

  it("should return the middle one of an odd count, whatever the order", () => {
    const list = toYuga([sorted[3]!, sorted[0]!, sorted[4]!, sorted[2]!, sorted[1]!]);

    expect(yuga.median(...list)).toBe(list[3]);
    expect(yuga.median(list)).toBe(list[3]);
    expect(yuga.median(list[0])).toBe(list[0]);
  });

  it("should return the earlier middle one of an even count", () => {
    const list = toYuga([sorted[3]!, sorted[0]!, sorted[2]!, sorted[1]!]);

    expect(yuga.median(...list)).toBe(list[3]);
    expect(yuga.median(list[0], list[1])).toBe(list[1]);
  });

  it("should keep the first one on ties", () => {
    const [a, b, c] = toYuga(["2020-01-01", "2020-01-01", "2020-01-01"]);

    expect(yuga.median(a, b, c)).toBe(b);
    expect(yuga.median(a, b)).toBe(a);
  });

  it("should handle no input and invalid input", () => {
    const bad = yuga(invalid);

    expect(yuga.median()).toBeNull();
    expect(yuga.median([])).toBeNull();
    expect(yuga.median(...toYuga(sorted), bad)).toBe(bad);
    expect(yuga.median([bad, yuga(sorted[0])])).toBe(bad);
  });

  it("should not reorder the input array", () => {
    const list = toYuga([sorted[2]!, sorted[0]!, sorted[1]!]);
    const copy = [...list];

    yuga.median(list);

    expect(list).toEqual(copy);
  });
});

describe("minMax across factories", () => {
  // NOTE: `with` is cached, so a factory of its own comes from a different default time zone.
  const a = valid(base.with(minMax));
  const b = valid(base.tz.default("UTC").with(minMax));

  it("should return instances of its own factory, copying the ones of another", () => {
    const own = a("2024-01-01");
    const other = b("2024-06-01");

    expect(a.min(own, other)).toBe(own);
    expect(a.max(own, other)!.constructor).toBe(own.constructor);
    expect(a.max(own, other)).not.toBe(other);
    expect(a.max(own, other)!.valueOf()).toBe(other.valueOf());
    expect(a.median(other)!.constructor).toBe(own.constructor);
  });
});

describe("min and max with instances of another factory", () => {
  const first = valid(base.with(minMax));
  const second = valid(base.tz.default("UTC").with(minMax));

  it("returns an instance of the factory it is called on", () => {
    const early = second("2024-01-01T00:00Z");
    const late = first("2024-06-01T00:00Z");

    for (const result of [
      first.min(early, late),
      first.max([early, late]),
      first.median(early, late),
    ]) {
      expect(result!.constructor).toBe(first().constructor);
    }

    expect(first.min(early, late)!.toISOString()).toBe("2024-01-01T00:00:00.000Z");
    expect(first.max(early, late)!.toISOString()).toBe("2024-06-01T00:00:00.000Z");
    expect(early.constructor).toBe(second().constructor);
  });
});

describe("Dates a nanosecond apart", () => {
  const early = "2024-05-15T10:00:00.000000001Z";
  const middle = "2024-05-15T10:00:00.000000002Z";
  const late = "2024-05-15T10:00:00.000000003Z";

  it("should be told apart", () => {
    expect(yuga.min(late, early, middle)!.toISOString()).toBe(early);
    expect(yuga.max(early, late, middle)!.toISOString()).toBe(late);
    expect(yuga.median(late, early, middle)!.toISOString()).toBe(middle);
  });
});

describe("an instance without nanoseconds, of an older copy of the library", () => {
  it("should count as one with none", () => {
    const older = valid(base.with(minMax));
    const early = older.utc("2024-01-01T00:00:00Z");
    const late = early.add(1, "ns");
    const old = older.utc("2024-01-01T00:00:00Z");

    Reflect.deleteProperty(old, "$n");
    expect(older.max(old, late)).toBe(late);
    expect(older.min(late, old)).toBe(old);
    expect(older.median(late, old, late)).toBe(late);
  });
});

describe("Reasons of min-max (#733)", () => {
  it("should say why a date is invalid", async () => {
    const { minMax: addon } = await import("@/addons/min-max/index.js");
    const { yuga: plain } = await import("@/index.js");
    const factory = valid(plain.with(addon));

    for (const [made, reason] of <const>[[factory.min("nope", "2024-01-01")!, "unreadable"]])
      expect(Reflect.get(made, "reason")).toBe(reason);
  });
});
