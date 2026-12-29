import type * as Module from "@/index.js";
import type { Addon, yuga } from "@/index.js";
import dayjs from "dayjs";
import moment from "moment";
import { describe, expect, it, vi } from "vitest";

/**
 * Everything observable about an instance: its state, its unit fields and its outputs.
 */
const snapshot = (instance: yuga.Yuga<"format">) => ({
  state: [instance.$e, instance.$z, instance.$l, instance.$v],
  fields: [
    instance.y,
    instance.M,
    instance.D,
    instance.d,
    instance.h,
    instance.m,
    instance.s,
    instance.ms,
    instance.w,
    instance.q,
  ],
  output: [instance.format(), instance.valueOf(), instance.toJSON(), instance.utcOffset()],
});

/**
 * Smoke tests over the whole public API, run against both the source (`tests/unit/sanity.test.ts`)
 * and the built bundle (`tests/bundle/sanity.test.ts`). They don't depend on the system's time
 * zone.
 */
const noop = (): void => {};

export const describeSanity = (
  module: typeof Module,
  addons: Addon<
    undefined,
    | "augment"
    | "bounds"
    | "conversions"
    | "diff"
    | "format"
    | "get"
    | "locales"
    | "setters"
    | "weeks"
    | "zoneNames"
  >[]
): void => {
  const { Yuga } = module;
  // NOTE: The methods the addons add (`diff`, `offsetName`, locales of any tag) are called on a factory
  // that has them, core's own is `base`.
  const base = module.yuga;
  const yuga = base.with(...addons);

  /**
   * What a call returns: an instance, a primitive (by `typeof`) or an instance of a class.
   */
  type Kind =
    | "yuga"
    | "number"
    | "string"
    | "boolean"
    | "Date"
    | "ZonedDateTime"
    | "Instant"
    | "PlainDate";

  /**
   * What a call returns, see `Kind`.
   */
  type Result =
    | yuga.Yuga
    | number
    | string
    | boolean
    | Date
    | Temporal.ZonedDateTime
    | Temporal.Instant
    | Temporal.PlainDate
    | null;

  /**
   * The kind of a value, see `Kind`.
   */
  const kindOf = (value: Result): string => {
    if (yuga.isYuga(value)) return "yuga";
    if (value instanceof Date) return "Date";
    if (value instanceof Temporal.ZonedDateTime) return "ZonedDateTime";
    if (value instanceof Temporal.Instant) return "Instant";
    if (value instanceof Temporal.PlainDate) return "PlainDate";

    return typeof value;
  };

  /**
   * What a call answers for an invalid instance, by the kind it returns for a valid one: invalid
   * instances and dates, `NaN`, `false`, and a `RangeError` for the Temporal conversions.
   */
  const invalidAnswers: Record<Kind, string> = {
    yuga: "invalid",
    number: "NaN",
    string: "string",
    boolean: "false",
    Date: "invalid",
    ZonedDateTime: "null",
    Instant: "null",
    PlainDate: "null",
  };

  /**
   * What a call answered for an invalid instance, see `invalidAnswers`.
   */
  const invalidAnswerOf = (call: () => Result): string => {
    try {
      const result = call();

      if (yuga.isYuga(result)) return result.isValid() ? "valid" : "invalid";
      if (result instanceof Date) return Number.isNaN(result.getTime()) ? "invalid" : "valid";
      if (typeof result === "number") return Number.isNaN(result) ? "NaN" : "number";
      if (result === null) return "null";

      return typeof result === "boolean" ? String(result) : typeof result;
    } catch (error) {
      return error instanceof RangeError ? "RangeError" : "error";
    }
  };

  /**
   * Every instance method, called with representative arguments, and the kind of value it returns.
   */
  const calls: [
    name: string,
    call: (
      instance: yuga.Yuga<
        "bounds" | "diff" | "format" | "get" | "locales" | "setters" | "zoneNames"
      >
    ) => Result,
    kind: Kind,
  ][] = [
    ["clone()", (instance) => instance.clone(), "yuga"],
    ["get()", (instance) => instance.get(), "string"],
    ["get(unit)", (instance) => instance.get("month") - 1, "number"],
    ["set(unit, value)", (instance) => instance.set("month", 14), "yuga"],
    ...(
      [
        "millisecond",
        "second",
        "minute",
        "hour",
        "day",
        "week",
        "date",
        "month",
        "quarter",
        "year",
      ] as const
    ).flatMap(
      (
        unit
      ): [
        string,
        (
          instance: yuga.Yuga<
            "bounds" | "diff" | "format" | "get" | "locales" | "setters" | "zoneNames"
          >
        ) => Result,
        Kind,
      ][] => [
        [
          `${unit}()`,
          (instance) => (<typeof instance & yuga.Yuga<"weeks">>instance)[unit](),
          "number",
        ],
        [
          `${unit}(value)`,
          (instance) => (<typeof instance & yuga.Yuga<"weeks">>instance)[unit](2),
          "yuga",
        ],
      ]
    ),
    ["add(value, unit)", (instance) => instance.add(1, "month"), "yuga"],
    ["add(value)", (instance) => instance.add(1), "yuga"],
    ["subtract(value, unit)", (instance) => instance.subtract(2, "week"), "yuga"],
    ["startOf(unit)", (instance) => (<yuga.Yuga<"bounds">>instance).startOf("quarter"), "yuga"],
    ["endOf(unit)", (instance) => (<yuga.Yuga<"bounds">>instance).endOf("isoWeek"), "yuga"],
    ["isBefore(that)", (instance) => (<yuga.Yuga<"bounds">>instance).isBefore(0), "boolean"],
    [
      "isSameOrBefore(that, unit)",
      (instance) => (<yuga.Yuga<"bounds">>instance).isSameOrBefore(0, "day"),
      "boolean",
    ],
    [
      "isSame(that, unit)",
      (instance) => (<yuga.Yuga<"bounds">>instance).isSame(instance, "year"),
      "boolean",
    ],
    [
      "isSameOrAfter(that, unit)",
      (instance) => (<yuga.Yuga<"bounds">>instance).isSameOrAfter(0, "M"),
      "boolean",
    ],
    [
      "isAfter(that)",
      (instance) => (<yuga.Yuga<"bounds">>instance).isAfter(new Date(0)),
      "boolean",
    ],
    ["isValid()", (instance) => instance.isValid(), "boolean"],
    ["diff()", (instance) => (<yuga.Yuga<"diff">>instance).diff(), "number"],
    [
      "diff(that, unit, float)",
      (instance) => (<yuga.Yuga<"diff">>instance).diff(0, "month", true),
      "number",
    ],
    [
      "diff(that, unit, options)",
      (instance) => (<yuga.Yuga<"diff">>instance).diff(0, "y", { float: true }),
      "number",
    ],
    ["format()", (instance) => (<yuga.Yuga<"format">>instance).format(), "string"],
    [
      "format(template)",
      (instance) => (<yuga.Yuga<"format">>instance).format("dddd, MMMM Do YYYY [at] h A Z"),
      "string",
    ],
    ["locale()", (instance) => (<yuga.Yuga<"locales">>instance).localeName, "string"],
    ["locale(preset)", (instance) => (<yuga.Yuga<"locales">>instance).locale("de"), "yuga"],
    ["tz()", (instance) => instance.timeZoneId, "string"],
    ["tz(zone)", (instance) => instance.tz("Asia/Kathmandu"), "yuga"],
    ["tz(zone, keepLocalTime)", (instance) => instance.tz("Europe/Berlin", true), "yuga"],
    ["utc()", (instance) => instance.utc(), "yuga"],
    ["utc(keepLocalTime)", (instance) => instance.utc(true), "yuga"],
    ["local()", (instance) => instance.local(), "yuga"],
    ["daysInMonth()", (instance) => instance.daysInMonth, "number"],
    ["utcOffset()", (instance) => instance.utcOffset(), "number"],
    [
      "unix()",
      (instance) => (<typeof instance & yuga.Yuga<"conversions">>instance).unix(),
      "number",
    ],
    ["toDate()", (instance) => instance.toDate(), "Date"],
    ["toTemporal()", (instance) => instance.toTemporal(), "ZonedDateTime"],
    [
      "toInstant()",
      (instance) => (<typeof instance & yuga.Yuga<"conversions">>instance).toInstant(),
      "Instant",
    ],
    [
      "toPlainDate()",
      (instance) => (<typeof instance & yuga.Yuga<"conversions">>instance).toPlainDate(),
      "PlainDate",
    ],
    ["toJSON()", (instance) => instance.toJSON(), "string"],
    ["toISOString()", (instance) => instance.toISOString(), "string"],
    ["toString()", (instance) => instance.toString(), "string"],
    ["toUTCString()", (instance) => instance.toUTCString(), "string"],
    ["valueOf()", (instance) => instance.valueOf(), "number"],
  ];

  /**
   * Instances in UTC, in a time zone with an unusual offset and locale, and in the system's time
   * zone.
   */
  const instances = () => [
    yuga("2024-01-31 10:20:30.040", { utc: true }),
    yuga.tz("2024-05-15 10:20:30.040", "Asia/Kathmandu").locale("fr"),
    yuga(new Date(2024, 1, 29, 23, 59, 59, 999)),
  ];

  describe("API surface", () => {
    it("should expose the factory's statics", () => {
      for (const name of ["isYuga", "unix", "tz", "locale", "with", "augment", "define"] as const) {
        expect(yuga[name]).toBeTypeOf("function");
      }
      expect(Object.keys(yuga).toSorted()).toEqual([
        "$",
        "Ls",
        "augment",
        "define",
        "en",
        "isYuga",
        "locale",
        "locales",
        "tz",
        "unix",
        "utc",
        "with",
      ]);
      expect(yuga.Ls).toBe(yuga.locales);
      expect(yuga.locales["en"]).toBe(yuga.en);
      expect(yuga.$.parse).toBeTypeOf("function");
      expect(yuga.$).not.toHaveProperty("cascade");
      expect(yuga.$.zone).toBeTypeOf("function");
      expect(yuga.$.epoch).toBeTypeOf("function");
      expect(yuga.$.hook).toBeTypeOf("function");
      expect(yuga.$.format).toBe("YYYY-MM-DDTHH:mm:ssZ");
    });

    it("should have every method on the prototype", () => {
      expect(Reflect.ownKeys(Yuga.prototype).map(String).toSorted()).toEqual([
        "$T",
        "$isYugaClass",
        "$v",
        "D",
        "M",
        "Symbol(nodejs.util.inspect.custom)",
        "add",
        "clone",
        "constructor",
        "d",
        "date",
        "day",
        "daysInMonth",
        "h",
        "hour",
        "isUTC",
        "isValid",
        "local",
        "m",
        "microsecond",
        "millisecond",
        "minute",
        "month",
        "ms",
        "nanosecond",
        "ns",
        "q",
        "quarter",
        "s",
        "second",
        "subtract",
        "toDate",
        "toISOString",
        "toJSON",
        "toString",
        "toTemporal",
        "tz",
        "us",
        "utc",
        "utcOffset",
        "valueOf",
        "y",
        "year",
      ]);
    });

    it("should have the methods of the addons only on the factories that have them", () => {
      expect(Reflect.ownKeys(Object.getPrototypeOf(yuga(0))).map(String)).toEqual(
        expect.arrayContaining(["diff", "offsetName", "startOf", "isSame"])
      );
      expect(base(0)).not.toHaveProperty("diff");
      expect(base(0)).not.toHaveProperty("offsetName");
      expect(base(0)).not.toHaveProperty("startOf");
      expect(base(0)).not.toHaveProperty("isBefore");
    });

    it("should keep the state in own fields, and nothing else enumerable", () => {
      const instance = yuga(0, { utc: true });

      expect(Object.keys(instance)).toEqual(["$e", "$n", "$z", "$l", "$k", "$h", "$c"]);
      expect(Object.getPrototypeOf(base(0, { utc: true }))).toBe(Yuga.prototype);
      expect(instance).toBeInstanceOf(Yuga);
      expect(Yuga.create(0, "UTC")).toBeInstanceOf(Yuga);
    });

    it.each(calls)("should return the right kind of value from %s", (_, call, kind) => {
      for (const instance of instances()) {
        expect(kindOf(call(instance))).toBe(kind);
      }
    });

    it("should return the right kind of value from the factory", () => {
      expect(yuga()).toBeInstanceOf(Yuga);
      // @ts-expect-error A format needs `customParseFormat`, which these addons lack: it is invalid.
      expect(yuga(0, "x")).toBeInstanceOf(Yuga);
      expect(yuga(0, { utc: true })).toBeInstanceOf(Yuga);
      // @ts-expect-error A format needs `customParseFormat`, which these addons lack: it is invalid.
      expect(yuga("2024", "YYYY", "fr")).toBeInstanceOf(Yuga);
      expect(yuga.unix(0)).toBeInstanceOf(Yuga);
      expect(yuga.tz(0, "UTC")).toBeInstanceOf(Yuga);
      // @ts-expect-error A format needs `customParseFormat`, which these addons lack: it is invalid.
      expect(yuga.tz("2024", "YYYY", "UTC")).toBeInstanceOf(Yuga);
      expect(new Yuga({ parsable: 0 })).toBeInstanceOf(Yuga);
      expect(yuga.locale()).toBeTypeOf("string");
      expect(yuga.isYuga(yuga())).toBe(true);
    });
  });

  describe("Immutability", () => {
    it.each(calls)("should not change the instance when calling %s", (_, call) => {
      for (const instance of [...instances(), yuga(null), yuga.tz(null, "Asia/Tokyo")]) {
        const before = snapshot(instance);
        const global = yuga.locale();

        // NOTE: Nothing throws, invalid instances too.
        call(instance);

        expect(snapshot(instance)).toEqual(before);
        expect(yuga.locale()).toBe(global);
      }
    });

    it("should return new instances rather than the instance itself", () => {
      for (const instance of instances()) {
        for (const [, call] of calls.filter(([, , kind]) => kind === "yuga")) {
          expect(call(instance)).not.toBe(instance);
        }
      }
    });

    it("should not change the parsables", () => {
      const date = new Date(2024, 4, 15);
      const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20[Asia/Tokyo]");
      const source = yuga(date);

      yuga(date).set("year", 2000);
      yuga(zoned).add(1, "day");
      yuga(source).locale("fr").utc();

      expect(+date).toBe(+new Date(2024, 4, 15));
      expect(zoned.toString()).toBe("2024-05-15T10:20:00+09:00[Asia/Tokyo]");
      expect([source.$e, source.$z, source.$l]).toEqual([+date, undefined, "en"]);
    });

    it("should not share the date returned by toDate", () => {
      const instance = yuga(0, { utc: true });

      instance.toDate().setFullYear(2000);

      expect(instance.valueOf()).toBe(0);
      expect(instance.toDate()).not.toBe(instance.toDate());
    });
  });

  describe("isYuga", () => {
    it("should be true for instances", () => {
      for (const value of [
        yuga(),
        yuga(null),
        yuga(0).clone(),
        Yuga.create(0, "UTC"),
        new Yuga({ parsable: 0 }),
        yuga.tz(0, "Asia/Tokyo"),
      ]) {
        expect(yuga.isYuga(value)).toBe(true);
      }
    });

    it("should be false for everything else, the same as Day.js's isDayjs", () => {
      for (const value of [
        undefined,
        null,
        0,
        Number.NaN,
        "2024-05-15",
        true,
        {},
        [],
        Object.create(null),
        new Date(),
        moment(),
        Temporal.Now.zonedDateTimeISO(),
        Temporal.Now.instant(),
        () => yuga(),
        Yuga,
        yuga,
      ]) {
        expect(yuga.isYuga(value)).toBe(false);
        expect(dayjs.isDayjs(value)).toBe(false);
      }
      expect(yuga.isYuga(dayjs())).toBe(false);
      expect(dayjs.isDayjs(yuga())).toBe(false);
    });
  });

  describe("Serialization", () => {
    const value = "2024-05-15T10:20:30.040Z";

    it("should serialize to JSON the same as Day.js", () => {
      expect(JSON.stringify({ at: yuga(value) })).toBe(JSON.stringify({ at: dayjs(value) }));
      expect(JSON.stringify({ at: yuga(value) })).toBe('{"at":"2024-05-15T10:20:30.040Z"}');
      expect(JSON.stringify([yuga.tz(value, "Asia/Tokyo")])).toBe('["2024-05-15T10:20:30.040Z"]');
      expect(JSON.stringify({ at: yuga(null) })).toBe(JSON.stringify({ at: dayjs(null) }));
      expect(JSON.stringify({ at: yuga(null) })).toBe('{"at":null}');
    });

    it("should round trip through JSON", () => {
      for (const instance of instances()) {
        expect(+yuga(JSON.parse(JSON.stringify(instance)) as string)).toBe(+instance);
      }
    });

    it("should coerce to a number by valueOf, the same as Day.js", () => {
      const instance = yuga(value);
      const expected = dayjs(value);

      expect(+instance).toBe(Date.parse(value));
      expect(Number(instance)).toBe(+expected);
      expect(instance.valueOf()).toBe(expected.valueOf());
      // NOTE: Without `Symbol.toPrimitive`, `+` with a string reads `valueOf` (`Date` reads `toString`).
      expect(`${instance + ""}`).toBe(`${expected + ""}`);
      expect(instance + "").toBe(String(Date.parse(value)));
      // @ts-expect-error -- arithmetic on an instance, by `valueOf`.
      expect(instance + 1).toBe(Date.parse(value) + 1);
      expect(
        // @ts-expect-error -- arithmetic on an instance, by `valueOf`.
        instance -
          // @ts-expect-error -- the same for the other operand.
          yuga(0)
      ).toBe(Date.parse(value));
      expect(yuga(0) < instance).toBe(true);
      expect(yuga(0) > instance).toBe(false);
      expect(Number(yuga(null))).toBeNaN();
    });

    it("should coerce to a string by toString", () => {
      const instance = yuga(value);

      expect(`${instance}`).toBe(instance.toString());
      expect(String(instance)).toBe(instance.toString());
      expect(`${yuga(null)}`).toBe("Invalid Date");
      // NOTE: Intentional, Day.js's `toString()` is the UTC string (yuga's `toUTCString()`).
      expect(`${dayjs(value)}`).toBe(instance.toUTCString());
    });

    it("should output the same strings as Day.js and Date", () => {
      for (const parsable of [value, 0, -1, 8.64e15, -8.64e15, "2024-02-29 23:59:59.999"]) {
        const instance = yuga(parsable);
        // NOTE: A wall clock is read in the system's time zone: Temporal's epoch for it, Day.js reads
        // the rest (an instant, a number).
        const expected = dayjs(
          typeof parsable === "string" && !parsable.endsWith("Z")
            ? Temporal.PlainDateTime.from(parsable.replace(" ", "T")).toZonedDateTime(
                Temporal.Now.timeZoneId()
              ).epochMilliseconds
            : parsable
        );
        const date = new Date(+expected);

        expect(instance.valueOf()).toBe(expected.valueOf());
        expect(instance.toISOString()).toBe(expected.toISOString());
        expect(instance.toJSON()).toBe(expected.toJSON());
        expect(instance.toUTCString()).toBe(expected.toString());
        expect(instance.toUTCString()).toBe(date.toUTCString());
        // NOTE: Intentional, the local string the same as `Date` (in the system's time zone).
        expect(instance.toString()).toBe(date.toString());
        expect((<typeof instance & yuga.Yuga<"conversions">>instance).unix()).toBe(expected.unix());
        expect(instance.toDate()).toEqual(expected.toDate());
      }
    });

    it("should output strings in the instance's time zone", () => {
      const instance = yuga.tz("2024-05-15 10:20:30.040", "Asia/Kathmandu");

      expect(instance.toString()).toBe("Wed May 15 2024 10:20:30 GMT+0545 (Nepal Time)");
      // NOTE: Core's own `toString` has the offset where the name is.
      expect(String(base.tz("2024-05-15 10:20:30.040", "Asia/Kathmandu"))).toBe(
        "Wed May 15 2024 10:20:30 GMT+0545"
      );
      expect(instance.toUTCString()).toBe("Wed, 15 May 2024 04:35:30 GMT");
      expect(instance.toISOString()).toBe("2024-05-15T04:35:30.040Z");
      expect(instance.format()).toBe("2024-05-15T10:20:30+05:45");
      expect(instance.utc().format()).toBe("2024-05-15T04:35:30Z");
    });
  });

  /**
   * Invalid instances in several time zones, not in UTC (see the `utcOffset` bug below).
   */
  const invalids = () => [
    yuga(null),
    yuga.tz("garbage", "Asia/Tokyo"),
    yuga("2024-05-15", { zone: "Europe/Berlin" }).set("year", 300_000),
  ];

  describe("Invalid instances", () => {
    // NOTE: Invalid instances answer every method the same way, whatever their time zone.
    it.each(calls)("should answer %s consistently", (name, call, kind) => {
      // NOTE: `toJSON` is `null` (the same as Day.js), `toISOString` is "Invalid Date" (`Date` and
      // Day.js throw).
      const expected = { "toJSON()": "null" }[name] ?? invalidAnswers[kind];

      for (const invalid of [...invalids(), yuga(Number.NaN, { utc: true })]) {
        if (name === "utcOffset()" && invalid.$z === "UTC") continue;

        expect(invalidAnswerOf(() => call(invalid))).toBe(expected);
      }
    });

    it("should answer the string methods the same as Day.js", () => {
      const expected = dayjs(null);

      for (const invalid of invalids()) {
        expect(invalid.format()).toBe(expected.format());
        expect(invalid.format("YYYY")).toBe("Invalid Date");
        expect(invalid.toString()).toBe("Invalid Date");
        expect(invalid.toUTCString()).toBe("Invalid Date");
        expect(invalid.toJSON()).toBe(expected.toJSON());
        expect(invalid.toJSON()).toBeNull();
        expect(invalid.toISOString()).toBe("Invalid Date");
        expect(() => expected.toISOString()).toThrow(RangeError);
        expect(invalid.get()).toBe("Invalid Date");
        expect(invalid.locale()).toBe("en");
        expect(invalid.tz()).toBe(invalid.$z ?? Temporal.Now.timeZoneId());
      }
    });

    it("should answer the numeric methods the same as Day.js", () => {
      const expected = dayjs(null);

      for (const invalid of invalids()) {
        expect(invalid.valueOf()).toBe(expected.valueOf());
        expect((<yuga.Yuga<"conversions">>invalid).unix()).toBe(expected.unix());
        expect(invalid.daysInMonth()).toBe(expected.daysInMonth());
        expect(invalid.utcOffset()).toBe(expected.utcOffset());
        expect(invalid.isValid()).toBe(expected.isValid());
        expect((<yuga.Yuga<"bounds">>invalid).isSame(invalid)).toBe(expected.isSame(expected));
        expect((<yuga.Yuga<"bounds">>invalid).isBefore(0)).toBe(expected.isBefore(0));
        expect((<yuga.Yuga<"bounds">>invalid).isAfter(0)).toBe(expected.isAfter(0));
        expect((<yuga.Yuga<"diff">>invalid).diff(0, "ms")).toBe(expected.diff(0, "ms"));
        expect(yuga(0).diff(<never>invalid)).toBeNaN();
      }
    });

    // NOTE: Intentional, `utcOffset()` is `NaN` when invalid in every time zone, UTC included (Day.js's
    // `utc` plugin gives `0`, `dayjs.utc(null).utcOffset()`).
    it("should get a NaN offset in UTC when invalid", () => {
      expect(yuga(null, { utc: true }).utcOffset()).toBeNaN();
      expect(yuga(null).utc().utcOffset()).toBeNaN();
    });
  });

  describe("Addons", () => {
    it("should return the function it is given from defineAddon", () => {
      expect(module.defineAddon<undefined>(noop)).toBe(noop);
      expect(module.defineAddon<undefined>(noop, [])).toBe(noop);
      expect(module.defineAddon<undefined>(noop, [])).toHaveProperty("dependencies", []);
    });

    it("should install an addon with its config, its class and its factory", () => {
      const install = vi.fn<Parameters<typeof module.defineAddon<{ option: number }>>[0]>();
      const addon = module.defineAddon<{ option: number }>(install);
      const child = yuga.with([addon, { option: 1 }]);

      expect(install).toHaveBeenCalledTimes(1);
      expect(install).toHaveBeenCalledWith({ option: 1 }, child().constructor, child);
      expect(child).not.toBe(yuga);
    });

    it("should let an addon add methods to every instance of its factory only", () => {
      const child = yuga.with(
        module.defineAddon<undefined>((_, Class) => {
          (<typeof Class.prototype & { tomorrow?: (this: yuga.Yuga) => yuga.Yuga }>(
            Class.prototype
          )).tomorrow = function (this: yuga.Yuga) {
            return this.add(1, "day");
          };
        })
      );

      const tomorrow = (<ReturnType<typeof child> & { tomorrow(): yuga.Yuga }>(
        child("2024-05-15", { utc: true })
      )).tomorrow();

      expect((<yuga.Yuga<"format">>tomorrow).format("YYYY-MM-DD")).toBe("2024-05-16");
      expect("tomorrow" in yuga("2024-05-15")).toBe(false);
    });
  });

  describe("Exports", () => {
    it("should export the factory and the class by name", () => {
      // NOTE: The build's `index.js` also exports bindings that addons import (`$ab`), not API.
      expect(
        Object.keys(module)
          .filter((name) => !/^\$[a-zA-Z]{1,3}$/.test(name))
          .toSorted()
      ).toEqual(["Yuga", "defineAddon", "yuga"]);
      expect(module.yuga).toBe(base);
      expect(module.Yuga).toBe(Yuga);
      expect(module.yuga.isYuga(new module.Yuga({ parsable: 0 }))).toBe(true);
    });
  });
};
