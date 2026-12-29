import { setters } from "@/addons/setters/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { iso } from "@/addons/iso/index.js";
import { lenientParse } from "@/addons/lenient-parse/index.js";
import { localizedFormat } from "@/addons/localized-format/index.js";
import { preParsePostFormat } from "@/addons/pre-parse-post-format/index.js";
import { defineAddon, yuga as root, type Addon, type yuga as yugaType } from "@/index.js";

import { duration } from "@/addons/duration/index.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const names = [
  "inputs",
  "preParsePostFormat",
  "localizedFormat",
  "duration",
  "customParseFormat",
] as const;

type Name = (typeof names)[number];

const addons = {
  inputs,
  preParsePostFormat,
  localizedFormat,
  duration,
  customParseFormat,
};

type Ids =
  | "inputs"
  | "duration"
  | "preParsePostFormat"
  | "bounds"
  | "format"
  | "locales"
  | "setters"
  // NOTE: Typed as there, the tests below are about the order it is installed in.
  | "customParseFormat";
let yuga = <yugaType.Factory<Ids>>root;

/**
 * An addon installed on the current factory itself, after what is set on it.
 */
const direct = (addon: Addon<undefined, string>): void =>
  addon(undefined, yuga().constructor, yuga);

/**
 * A factory with the addons installed in `order`, whatever the order the hooks compose the same.
 */
const install = (order: readonly Name[]): void => {
  // NOTE: Always a new factory, so the hooks a test sets are its own.
  yuga = <yugaType.Factory<Ids>>root.with(
    defineAddon<undefined>(() => {}),
    bounds,
    formatAddon,
    locales,
    lenientParse,
    setters,
    ...order.map((name) => addons[name])
  );
};

/**
 * Every order of a list.
 */
const permutations = <T>(list: readonly T[]): T[][] =>
  list.length
    ? list.flatMap((item, index) =>
        permutations(list.toSpliced(index, 1)).map((rest) => rest.toSpliced(0, 0, item))
      )
    : [[]];

const arabic = "٠١٢٣٤٥٦٧٨٩";

/**
 * Registers the `hooks` locale, whose `preparse` and `postformat` read and write Arabic digits.
 */
const registerLocale = (): void => {
  // NOTE: Not a literal in the call: `preparse` and `postformat` are the types of an addon this
  // factory's ids don't name.
  const hooks = {
    months: "Jan_Feb_Mar_Apr_May_Jun_Jul_Aug_Sep_Oct_Nov_Dec".split("_"),
    weekdays: "Sun_Mon_Tue_Wed_Thu_Fri_Sat".split("_"),
    ordinal: (n: number) => n,
    preparse: (input: string) => input.replace(/[٠-٩]/g, (digit) => String(arabic.indexOf(digit))),
    postformat: (output: string) => output.replace(/\d/g, (digit) => arabic[+digit]!),
  };

  yuga.define({ locales: { hooks } });
};

/**
 * What each addon changes, as plain values, with the addons installed in `order`.
 */
const results = (order: readonly Name[]) => {
  install(order);
  registerLocale();

  const base = yuga("2024-01-30T10:00:00");

  return [
    yuga([2024, 4, 15, 10, 20]).valueOf(),
    yuga([]).isValid(),
    yuga({ year: 2024, month: 4, day: 15, hour: 10 }).valueOf(),
    yuga({}).isValid(),
    yuga.utc([2024, 0, 1]).valueOf(),
    base.add({ months: 1, days: 1 }).valueOf(),
    base.subtract({ days: 1, hours: 2 }).valueOf(),
    base.add(yuga.duration({ months: 1, days: 2, hours: 3 })).valueOf(),
    base.subtract(yuga.duration(90, "minutes")).valueOf(),
    base.add(1, "day").valueOf(),
    base.subtract(1, "month").valueOf(),
    yuga("٢٠٢٤-٠٥-١٥", { locale: "hooks" }).valueOf(),
    base.locale("hooks").format("YYYY-MM-DD"),
    base.format("YYYY-MM-DD"),
    yuga("2024-05-15").valueOf(),
    yuga("05/15/2024 10:20 AM", "L LT").valueOf(),
    yuga("٠٥/١٥/٢٠٢٤", "L", "hooks").valueOf(),
    base.locale("hooks").format("LLL"),
    base.set({ year: 2023, month: 1, hour: 5 }).valueOf(),
    base.set({ hour: 5, month: 1, year: 2023 }).valueOf(),
    base.set("hour", 5).valueOf(),
  ];
};

afterEach(() => {
  vi.restoreAllMocks();
  install([]);
});

describe("core hooks", () => {
  it("should add null as nothing, never a throw", () => {
    expect(
      yuga(0)
        .add(<never>null, "day")
        .valueOf()
    ).toBe(0);
    expect(
      yuga(0)
        .subtract(<never>null, "day")
        .valueOf()
    ).toBe(0);
  });

  it("should read a value whose class has a handler without parse as invalid", () => {
    class Foo {
      valueOf() {
        return 5000;
      }
    }

    yuga.$.handlers.set(Foo, { add: (instance) => instance });

    try {
      expect(yuga(<never>new Foo()).isValid()).toBe(false);
    } finally {
      yuga.$.handlers.delete(Foo);
    }
  });

  it("should read the addons' values", () => {
    const values = results(names);

    expect(values[0]).toBe(new Date(2024, 4, 15, 10, 20).getTime());
    expect(values[2]).toBe(new Date(2024, 4, 15, 10).getTime());
    expect(values[11]).toBe(new Date(2024, 4, 15).getTime());
    expect(values[12]).toBe("٢٠٢٤-٠١-٣٠");
    expect(values[15]).toBe(new Date(2024, 4, 15, 10, 20).getTime());
    expect(values[16]).toBe(new Date(2024, 4, 15).getTime());
  });

  it.each(permutations(names))(
    "should give the same results installed in the order %s, %s, %s, %s, %s, %s",
    (...order) => {
      expect(results(order)).toEqual(results(names));
    }
  );

  it("should keep the core paths off the registries", () => {
    install(names);
    const handlers = vi.spyOn(yuga.$.handlers, "get");
    const instance = yuga("2024-05-15T10:20:30");

    yuga();
    yuga(1715767200000);
    yuga(new Date());
    yuga(instance);
    yuga(Temporal.Now.instant());
    instance.add(1, "day");
    instance.subtract(2, "hours");
    instance.add(1);
    instance.format();
    instance.set("hour", 3);
    instance.set("month", 2);
    instance.set("day", 0);
    instance.set("hour", 3);
    instance.set("day", 31);
    instance.set("year", 2020);
    yuga(NaN).set(<never>{ hour: 1 });

    expect(handlers).not.toHaveBeenCalled();

    yuga([2024]);
    yuga({ year: 2024 });
    yuga(1715767200000n);
    yuga(Temporal.PlainDate.from("2024-05-15"));
    instance.add({ days: 1 });
    instance.subtract(yuga.duration(1, "day"));
    instance.set({ hour: 1 });

    expect(handlers.mock.calls.map(([key]) => key)).toEqual([
      Array,
      Object,
      BigInt,
      Temporal.PlainDate,
      Object,
      yuga.duration().constructor,
      Object,
    ]);
  });

  it("should set an object by its handler, whatever the order of the addons", () => {
    for (const order of [names, names.toReversed()]) {
      install(order);

      expect(yuga("2024-05-15T10:20:30").set({ hour: 1, minute: 2 }).format("HH:mm:ss")).toBe(
        "01:02:30"
      );
    }
  });

  it("should set by the handler of an object's class", () => {
    install([]);

    class Time {
      constructor(
        readonly hour: number,
        readonly minute: number
      ) {}
    }

    const handler = vi.fn<(instance: yugaType.Yuga, time: Time) => yugaType.Yuga>(
      (instance, time) =>
        (<yugaType.Yuga<"setters">>instance).set("hour", time.hour).set("minute", time.minute)
    );
    const instance = yuga("2024-05-15T10:20:30");
    const time = new Time(7, 45);

    yuga.$.handlers.set(Time, { set: handler });

    expect(instance.set(<never>time).format("YYYY-MM-DD HH:mm:ss")).toBe("2024-05-15 07:45:30");
    expect(handler).toHaveBeenCalledExactlyOnceWith(instance, time);
    // NOTE: An invalid instance stays as it is, the handler isn't asked.
    expect(
      yuga(NaN)
        .set(<never>time)
        .isValid()
    ).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);
    // NOTE: By the value's own class: `add` has no handler here.
    expect(instance.add(<never>time).isValid()).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("should read other values as before without the addons", () => {
    install([]);
    const instance = yuga("2024-05-15T10:20:30");

    expect(yuga.$.preparse).toBeUndefined();
    expect(yuga.$.postformat).toBeUndefined();
    expect(yuga.$.parseFormat).toBeUndefined();
    expect(yuga.$.parseFormatted).toBeUndefined();
    expect(yuga.$.parseTokens).toBeUndefined();
    expect(yuga("05/15/2024", "MM/DD/YYYY").isValid()).toBe(false);
    expect(yuga([2024, 4, 15]).isValid()).toBe(false);
    expect(yuga(<never>{ year: 2024 }).isValid()).toBe(false);
    expect(instance.add(<never>{ days: 1 }).isValid()).toBe(false);
    expect(instance.add(<never>"2", "day").valueOf()).toBe(instance.add(2, "day").valueOf());
    expect(instance.subtract(<never>1n, "day").valueOf()).toBe(instance.add(-1, "day").valueOf());
  });

  it("should read BigInts and Temporal plain values as invalid without their extensions", () => {
    install([]);

    for (const value of [
      1715767200000n,
      0n,
      Temporal.PlainDate.from("2024-05-15"),
      Temporal.PlainDateTime.from("2024-05-15T10:20"),
      Temporal.PlainDate.from("2024-05-15").withCalendar("hebrew"),
      Temporal.PlainTime.from("10:20"),
      Temporal.PlainYearMonth.from("2024-05"),
    ]) {
      expect(yuga(<never>value).isValid()).toBe(false);
      expect(yuga(<never>value, { zone: "Asia/Tokyo" }).isValid()).toBe(false);
      expect(yuga.utc(<never>value).isValid()).toBe(false);
      expect(yuga("2024-05-15").isBefore(<never>value)).toBe(false);
    }

    expect(yuga.unix(1715767200n).valueOf()).toBe(1715767200000);
    expect(yuga(Temporal.Instant.fromEpochMilliseconds(1)).valueOf()).toBe(1);
    expect(yuga(Temporal.Now.zonedDateTimeISO("Asia/Tokyo")).format("Z")).toBe("+09:00");
  });

  it("should apply postformat once, to the outermost format", () => {
    install([]);
    const postformat = vi.fn<(output: string) => string>((output) => `(${output})`);

    yuga.$.postformat = postformat;
    yuga.$.formatToken("NESTED", (instance, locale, format) => format(instance, "YYYY", locale));

    expect(yuga("2024-05-15").format("NESTED-MM")).toBe("(2024-05)");
    expect(postformat).toHaveBeenCalledTimes(1);
  });
});

const installIso = (): void => direct(iso);

const identity: NonNullable<yugaType.Utils["preparse"]> = (input) => input;

/**
 * An addon of the test's own that reads and writes dates with slashes, on top of the hooks already
 * set.
 */
const slashes = (): void => {
  yuga.$.hook(
    "preparse",
    (previous) => (input, config) => (previous?.(input, config) ?? input).replaceAll("/", "-")
  );
  yuga.$.hook(
    "postformat",
    (previous) => (output, instance) =>
      (previous?.(output, instance) ?? output).replaceAll("-", "/")
  );
};

/**
 * An addon of the test's own that reads the format `short` as `L`, on top of the hook already set.
 */
const short = (): void =>
  yuga.$.hook(
    "parseFormat",
    (previous) => (format, config) => (previous?.(format, config) ?? format).replace("short", "L")
  );

describe("yuga.$.hook", () => {
  const seen: yugaType.Utils<never>[] = [];

  // NOTE: Each test starts on a new factory with the default addons, in any order of the tests.
  beforeEach(() => install([]));

  /**
   * An addon of the test's own that reads `"tokyo <date>"` as a date in Tokyo, with both of the
   * hooks `iso` sets. It calls `this.parse` the same as `iso` does.
   */
  const tokyo = (): void => {
    yuga.$.hook(
      "parseString",
      (previous) =>
        function (this: yugaType.Utils, input, config, timeZone) {
          seen.push(this);

          return input.startsWith("tokyo ")
            ? this.parse({ ...config, parsable: input.slice(6) }, timeZone)
            : previous?.(input, config, timeZone);
        }
    );
    yuga.$.hook("zoneOf", (previous) => (config) => {
      const { parsable } = config;

      return typeof parsable === "string" && parsable.startsWith("tokyo ")
        ? "Asia/Tokyo"
        : previous?.(config);
    });
  };

  afterEach(() => {
    seen.length = 0;
  });

  it("should pass undefined as the previous hook when none is set", () => {
    const wrap = vi.fn<(previous: yugaType.Utils["preparse"]) => typeof identity>(() => identity);

    yuga.$.hook("preparse", wrap);

    expect(wrap).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(yuga.$.preparse).toBe(identity);
  });

  it.each([
    ["iso first", [installIso, tokyo]],
    ["iso last", [tokyo, installIso]],
  ])("should chain parseString and zoneOf with iso's, %s", (_, order) => {
    const { parse } = yuga.$;

    for (const add of order) add();

    // NOTE: `iso`'s own strings: a week date (it calls `this.parse`), an annotation (`zoneOf` calls
    // `this.zone`), a date that doesn't exist, an unknown time zone.
    expect(yuga("2024-W20-3").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(yuga("2024-05-15T10:20:30+02:00[Europe/Paris]").timeZoneId).toBe("Europe/Paris");
    expect(yuga("2024-05-15T10:20:30+02:00[Europe/Paris]").valueOf()).toBe(
      Date.parse("2024-05-15T08:20:30Z")
    );
    expect(yuga("2024-W54-1").isValid()).toBe(false);
    expect(yuga("2024-05-15T10:20:30[Nowhere/Land]").isValid()).toBe(false);
    // NOTE: The other addon's.
    expect(yuga("tokyo 2024-05-15 10:00").toISOString()).toBe("2024-05-15T01:00:00.000Z");
    expect(yuga("tokyo 2024-05-15 10:00").timeZoneId).toBe("Asia/Tokyo");
    expect(yuga("tokyo 2024-W20-3").format("YYYY-MM-DD Z")).toBe("2024-05-15 +09:00");
    // NOTE: Strings neither reads are left to `Date`, in the default time zone.
    expect(yuga("May 15, 2024 10:20").valueOf()).toBe(Date.parse("May 15, 2024 10:20"));
    // NOTE: A default time zone makes a factory of its own, without the hooks set on this one.
    expect(
      root.with(iso, formatAddon).tz.default("Asia/Kolkata")("2024-136").format("YYYY-MM-DD Z")
    ).toBe("2024-05-15 +05:30");
    // NOTE: A hook is called on `yuga.$` wherever it is in the chain.
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((self) => self === yuga.$)).toBe(true);
    // NOTE: Hooks are plain properties, the fast path only looks at `parse` and `zone`.
    expect(yuga.$.parse).toBe(parse);
  });

  it("should replace the hooks of others when one is assigned directly", () => {
    installIso();
    yuga.$.parseString = () => undefined;

    expect(yuga("2024-W20-3").format("YYYY-MM-DD")).not.toBe("2024-05-15");

    yuga.$.hook("postformat", () => (output) => `${output}a`);
    yuga.$.postformat = (output) => `${output}!`;

    expect(yuga("2024-05-15").format("YYYY")).toBe("2024!");
  });

  it("should compose preparse, the newest reads the output of the previous one", () => {
    const given: (yugaType.Utils["preparse"] | yugaType.Config["parsable"])[] = [];

    yuga.$.hook("preparse", (previous) => (input, config) => {
      given.push(previous, config.parsable);

      return input.replace("first", "second");
    });
    yuga.$.hook(
      "preparse",
      (previous) => (input, config) =>
        (previous?.(input, config) ?? input).replace("second", "2024-05-15")
    );

    // NOTE: The other way around "first" would only become "second", an invalid date.
    expect(yuga("first").format("YYYY-MM-DD")).toBe("2024-05-15");
    expect(yuga("2024-05-16").format("YYYY-MM-DD")).toBe("2024-05-16");
    // NOTE: The first hook has no previous one, and the config keeps the string as given. Each string
    // is rewritten twice, for its epoch and for its nanoseconds.
    const first = [undefined, "first"];
    const second = [undefined, "2024-05-16"];

    expect(given).toEqual([...first, ...first, ...second, ...second]);
  });

  it("should compose postformat, the newest rewrites the output of the previous one", () => {
    yuga.$.hook("postformat", (previous) => (output, instance) => {
      expect(previous).toBeUndefined();
      expect(instance.year).toBe(2024);

      return `${output}a`;
    });
    yuga.$.hook(
      "postformat",
      (previous) => (output, instance) => `[${previous?.(output, instance) ?? output}]`
    );

    expect(yuga("2024-05-15").format("YYYY")).toBe("[2024a]");
  });

  it.each(["first", "last"])(
    "should compose with pre-parse-post-format installed %s",
    (position) => {
      registerLocale();

      if (position === "first") direct(preParsePostFormat);

      slashes();

      if (position === "last") direct(preParsePostFormat);

      const instance = yuga("٢٠٢٤/٠٥/١٥", { locale: "hooks" });

      expect(instance.valueOf()).toBe(new Date(2024, 4, 15).getTime());
      expect(instance.format("YYYY-MM-DD")).toBe("٢٠٢٤/٠٥/١٥");
      expect(yuga("2024/05/16 10:20").format("YYYY-MM-DD HH:mm")).toBe("2024/05/16 10:20");
    }
  );

  it("should compose parseFormat, localized-format expands the format of the previous hook", () => {
    direct(customParseFormat);
    short();
    direct(localizedFormat);

    expect(yuga("05/15/2024", "short").valueOf()).toBe(new Date(2024, 4, 15).getTime());
    expect(yuga("05/15/2024 10:20 AM", "L LT").valueOf()).toBe(
      new Date(2024, 4, 15, 10, 20).getTime()
    );

    // NOTE: The other way around nothing expands the `L` it writes, the order is the caller's.
    delete yuga.$.parseFormat;
    direct(localizedFormat);
    short();

    expect(yuga("05/15/2024", "short").isValid()).toBe(false);
    expect(yuga("05/15/2024", "L").valueOf()).toBe(new Date(2024, 4, 15).getTime());
  });
});
