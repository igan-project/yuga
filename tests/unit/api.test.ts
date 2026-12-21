import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { isDST } from "@/addons/is-dst/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { minMax } from "@/addons/min-max/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
// cspell:disable -- Month and weekday names in other languages.
import { type Addon, defineAddon, yuga as base, type yuga as yugaType } from "@/index.js";
import { unreadableValues } from "./helpers.js";
import dayjs from "dayjs";
import enGb from "dayjs/locale/en-gb.js";
import es from "dayjs/locale/es.js";
import customParseFormatPlugin from "dayjs/plugin/customParseFormat.js";
import utc from "dayjs/plugin/utc.js";
import moment from "moment";
import "moment/locale/fr.js";
import { test } from "@fast-check/vitest";
import * as fc from "fast-check";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  type MockInstance,
  onTestFinished,
  vi,
} from "vitest";
import { temporalCache as cache } from "./helpers.js";

const node = Boolean(
  (<{ process?: { versions?: { node?: string } } }>globalThis).process?.versions?.node
);

const yuga = base.with(customParseFormat, inputs, diff, locales, bounds);

// NOTE: `customParseFormat` is the Day.js plugin yuga's format parsing follows.
dayjs.extend(customParseFormatPlugin);
dayjs.extend(utc);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

afterEach(() => {
  yuga.locale("en");
});

/**
 * What Node.js's `util.inspect` (and `console.log`) prints for a value with a custom inspect.
 */
const inspect = (value: unknown): string =>
  (value as Record<symbol, () => string>)[Symbol.for("nodejs.util.inspect.custom")]?.() ?? "";

/**
 * Compares the public API against Day.js (core, `customParseFormat`, `utc`), Moment.js and
 * Temporal. `TZ` is "America/New_York" (see `vitest.config.ts`), the nightly run sets others.
 */
describe("Factory", () => {
  it("should read the week and the quarter on a factory with no addon", () => {
    const date = base("2024-05-15 10:20");

    expect(date.week()).toBe(20);
    expect(date.quarter()).toBe(2);
  });

  describe("Options", () => {
    const values = ["2024-05-15 10:20", "2024-01-31", "2024-05-15T10:20:30Z", 1715767230040];

    it.each(values)("should create %j in UTC the same as Day.js", (value) => {
      const instance = yuga(value, { utc: true });

      expect(+instance).toBe(+dayjs(value, { utc: true }));
      expect(+instance).toBe(+dayjs.utc(value));
      expect(instance.format()).toBe(dayjs.utc(value).format());
      expect(instance.$z).toBe("UTC");
    });

    it("should create instances in a locale the same as Day.js", () => {
      const instance = yuga("2024-05-15", { locale: "es" });
      const expected = dayjs("2024-05-15", { locale: "es" });

      expect(instance.locale()).toBe(expected.locale());
      expect(instance.format("MMMM")).toBe(expected.locale(es).format("MMMM"));
      // NOTE: Day.js core ignores a string as the second argument, yuga reads it as a format.
      expect(dayjs("2024-05-15", "es" as never).locale()).toBe("en");
    });

    it("should register a locale object", () => {
      const pirate = { ...yuga.en, name: "pirate", months: yuga.en.months.map((m) => `${m}, arr`) };

      expect(yuga("2024-05-15", { locale: pirate }).format("MMMM")).toBe("May, arr");
      expect(yuga.locales["pirate"]).toBe(pirate);
      expect(yuga.locale()).toBe("en");
    });

    it("should parse a format with options", () => {
      expect(+yuga("15/05/2024 10:20", { format: "DD/MM/YYYY HH:mm", utc: true })).toBe(
        Date.UTC(2024, 4, 15, 10, 20)
      );
      expect(+yuga("15/05/2024", { format: "DD/MM/YYYY", zone: "Asia/Tokyo" })).toBe(
        Date.UTC(2024, 4, 14, 15)
      );
    });

    it("should prefer the zone over utc and the parsable's own time zone", () => {
      const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20+09:00[Asia/Tokyo]");
      const instance = yuga(zoned, { zone: "Europe/Berlin", utc: true });

      expect(instance.$z).toBe("Europe/Berlin");
      expect(+instance).toBe(zoned.epochMilliseconds);
      expect(instance.hour()).toBe(3);
      // NOTE: The zoned date time of another time zone isn't reused as the cache.
      expect(instance.$T?.timeZoneId).toBe("Europe/Berlin");
      expect(yuga(zoned, {}).$T).toBe(zoned);
    });

    it("should treat null options as none", () => {
      expect(+yuga("2024-05-15", null as never)).toBe(+dayjs("2024-05-15"));
    });
  });

  describe("Statics", () => {
    it("should expose the locales the same as Day.js", () => {
      expect(yuga.Ls).toBe(yuga.locales);
      // NOTE: Day.js's types don't declare its `en` static.
      const dayjsEn = (dayjs as unknown as { en: { name: string; months: string[] } }).en;

      expect(dayjsEn).toBe(dayjs.Ls["en"]);
      expect(yuga.en.name).toBe(dayjsEn.name);
      expect(yuga.en.months).toEqual(dayjsEn.months);
      expect(yuga.locales["en"]).toBe(yuga.en);
    });

    it("should get and set the global locale the same as Day.js", () => {
      expect(yuga.locale()).toBe(dayjs.locale());
      expect(yuga.locale("en-GB")).toBe("en-gb");
      expect(yuga.locale()).toBe("en-gb");
      expect(yuga().locale()).toBe("en-gb");
      expect(yuga.locale("xx-unknown-tag-!")).toBe("en-gb");
      expect(yuga.locale("fr", undefined, true)).toBe("fr");
      expect(yuga.locale()).toBe("en-gb");
    });

    it("should create unix timestamps in the global locale", () => {
      yuga.locale("fr");

      expect(yuga.unix(1715767230).locale()).toBe("fr");
    });
  });

  describe("Addon helpers", () => {
    it("should normalize units the same as the methods", () => {
      expect(yuga.$.unit("Days")).toBe("d");
      expect(yuga.$.unit("M")).toBe("M");
      expect(yuga.$.unit("month")).toBe("M");
      expect(yuga.$.unit("ms")).toBe("ms");
      expect(yuga.$.unit("fortnight")).toBeNull();
    });

    it("should find the locale of instances and configs", () => {
      yuga.locale("de");

      expect(yuga.$.localeOf(yuga().locale("fr"))).toBe(yuga.locales["fr"]);
      expect(yuga.$.localeOf(yuga())).toBe(yuga.locales["de"]);
      expect(yuga.$.localeOf({ locale: "ja" })).toBe(yuga.locales["ja"]);
      expect(yuga.$.localeOf({ parsable: yuga().locale("fr") })).toBe(yuga.locales["fr"]);
      expect(yuga.$.localeOf({})).toBe(yuga.locales["de"]);
    });
  });
});

// NOTE: A copy of the library no other test has touched.
const fresh = async () => {
  vi.resetModules();

  return import("@/index.js");
};

// NOTE: `augment` changes core's class for good, so each test runs a fresh copy of the library
// (`vi.resetModules` doesn't in the browser project: Node.js only).
describe("augment", () => {
  // NOTE: Made before each test: other tests restore every mock, which would undo a spy made once.
  let warn: MockInstance<typeof console.warn>;

  beforeEach(() => {
    warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    warn.mockRestore();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  // NOTE: `augment` is an addon: the factory the tests call it on has it, `core` is the root one.
  // oxlint-disable-next-line unicorn/consistent-function-scoping -- it reads `fresh` of this block.
  const freshAugment = async () => {
    const module = await fresh();
    const { augment } = await import("@/addons/augment/index.js");

    return { ...module, core: module.yuga, yuga: module.yuga.with(augment) };
  };

  it.runIf(node)("combines with a factory that has augment", async () => {
    const { yuga: root, core } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const { isDST: dst } = await import("@/addons/is-dst/index.js");

    expect(core.with(dst).with(root.with(leap))("2024-05-15").isLeapYear()).toBe(true);
    expect(core.with(leap)(root)("2024-05-15").isLeapYear()).toBe(true);
  });

  it.runIf(node)("changes every factory, the ones made before too", async () => {
    const { yuga: root, core } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const { isDST: dst } = await import("@/addons/is-dst/index.js");
    const before = root.with(leap);
    const after = before.with(dst);
    let received: unknown[] = [];

    // NOTE: Called on a child factory, it still changes the root one.
    after.augment(
      (Class, factory) => {
        received = received.length ? received : [Class, factory];
        (<Record<string, unknown>>(<unknown>Class.prototype))["answer"] = () => 42;
        (<Record<string, unknown>>(<unknown>factory))["answered"] = () => 43;
        // NOTE: A member the others have of their own (every factory has `with`) is theirs.
        (<Record<string, unknown>>(<unknown>factory))["isYuga"] = () => "root";
      },
      { warn: false }
    );

    for (const factory of [root, before, after, root.with(dst), after.with(leap)]) {
      const instance = <Record<string, () => number>>(<unknown>factory("2024-05-15"));

      expect(instance["answer"]!()).toBe(42);
    }
    // NOTE: A member the root gets is reachable from every factory, before and after, and a
    // factory's own members win.
    for (const factory of [root, before, after, root.with(dst), after.with(leap)]) {
      expect((<Record<string, () => number>>(<unknown>factory))["answered"]!()).toBe(43);
    }
    expect((<Record<string, () => string>>(<unknown>core))["isYuga"]!()).toBe("root");
    expect(before.isYuga(before("2024-05-15"))).toBe(true);
    expect(after.isYuga(after("2024-05-15"))).toBe(true);
    expect(received[1]).toBe(core);
    expect(received[0]).toBe(Object.getPrototypeOf(root.with(leap)("2024-05-15").constructor));
  });

  it.runIf(node)("replaces a method of core, and runs every function in order", async () => {
    const { yuga: root } = await freshAugment();
    const calls: number[] = [];
    const child = root.with();

    root.augment(
      () => calls.push(1),
      (Class) => {
        calls.push(2);

        const { daysInMonth } = Class.prototype;

        Class.prototype.daysInMonth = function () {
          return daysInMonth.call(this) + 1000;
        };
      },
      () => calls.push(3),
      { warn: false }
    );
    expect([...new Set(calls)]).toEqual([1, 2, 3]);
    expect(root("2024-05-15T10:00:00Z", { utc: true }).daysInMonth()).toBe(1031);
    expect(child("2024-05-15T10:00:00Z", { utc: true }).daysInMonth()).toBe(1031);
  });

  it.runIf(node)(
    "reaches the methods addons wrap, in factories made before and after",
    async () => {
      const { yuga: root } = await freshAugment();
      const { shift } = await import("@/addons/shift/index.js");
      const { chronology } = await import("@/addons/chronology/index.js");
      const { duration: durations } = await import("@/addons/duration/index.js");
      const before = root.with(shift, chronology, durations);

      root.augment(
        (Class) => {
          const prototype = <Record<string, unknown>>(<unknown>Class.prototype);

          for (const name of ["add", "subtract", "daysInMonth", "toString"])
            prototype[name] = () => `core ${name}`;
        },
        { warn: false }
      );

      const after = root.with(durations, shift).with(chronology);

      for (const factory of [before, after]) {
        const date = <Record<string, (...args: unknown[]) => unknown>>(
          (<unknown>factory("2024-05-15"))
        );

        expect(date["add"]!(1, "day")).toBe("core add");
        expect(date["add"]!(factory.duration(1, "day"))).toBe("core add");
        expect(date["subtract"]!(1, "day")).toBe("core subtract");
        expect(date["daysInMonth"]!()).toBe("core daysInMonth");
        expect(date["toString"]!()).toBe("core toString");
      }
    }
  );

  it.runIf(node)("reaches the methods custom chronologies wrap", async () => {
    const { yuga: root } = await freshAugment();
    const { customChronology } = await import("@/addons/custom-chronology/index.js");
    const before = root.with([customChronology, { calendars: {} }]);

    root.augment(
      (Class) => {
        const prototype = <Record<string, unknown>>(<unknown>Class.prototype);

        prototype["daysInMonth"] = () => "core daysInMonth";
      },
      { warn: false }
    );

    const after = root.with([customChronology, { calendars: {} }]);

    for (const factory of [before, after]) {
      const date = <Record<string, (...args: unknown[]) => unknown>>(
        (<unknown>factory("2024-05-15"))
      );

      expect(date["daysInMonth"]!()).toBe("core daysInMonth");
    }
  });

  it.runIf(node)("reports a function of augment that returns a rejected promise", async () => {
    const { yuga: root } = await freshAugment();
    const error = new Error("late");
    const rejecting = () => Promise.reject(error);
    const unhandled = vi.fn<() => void>();

    process.on("unhandledRejection", unhandled);
    root.augment(<never>rejecting, { warn: false });
    await new Promise((resolve) => setTimeout(resolve, 10));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("threw"), rejecting, error);
  });

  it.runIf(node)("warns once in development, and not for { warn: false }", async () => {
    const { yuga: root } = await freshAugment();

    root.augment(() => {}, { warn: false });
    expect(warn).not.toHaveBeenCalled();
    root.augment(() => {});
    root.augment(() => {});
    root.with().augment(() => {});
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("escape hatch"));
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("`with`"));
  });

  it.runIf(node)("says nothing in production, or without a process", async () => {
    const { yuga: root } = await freshAugment();

    vi.stubEnv("NODE_ENV", "production");
    root.augment(() => {});
    root.augment(
      () => {
        throw new Error("broken");
      },
      { warn: false }
    );
    vi.unstubAllEnvs();
    vi.stubGlobal("process", undefined);
    expect(() => root.augment(() => {})).not.toThrow();
    expect(warn).not.toHaveBeenCalled();
  });

  it.runIf(node)("catches a function that throws, reports it, and runs the others", async () => {
    const { yuga: root } = await freshAugment();
    const error = new Error("broken");
    const thrower = () => {
      throw error;
    };
    let ran = 0;

    expect(() =>
      root.augment(
        () => ran++,
        thrower,
        () => ran++,
        { warn: false }
      )
    ).not.toThrow();
    expect(ran % 2).toBe(0);
    expect(ran).toBeGreaterThanOrEqual(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("threw"), thrower, error);
  });

  it.runIf(node)("does nothing for an addon, or for what isn't a function", async () => {
    const { yuga: root, defineAddon: define } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const ran: unknown[] = [];
    const own = define<undefined>((...args) => ran.push(args));

    // @ts-expect-error An addon is not a function of `augment`.
    root.augment(leap, { warn: false });
    // @ts-expect-error The same for one made here.
    root.augment(own, { warn: false });
    root.augment(<never>null, <never>1, <never>{ warn: false });
    expect(ran).toEqual([]);
    expect("isLeapYear" in root("2024-05-15")).toBe(false);
    expect(warn).not.toHaveBeenCalled();
    expect(root.with(leap)("2024-05-15").isLeapYear()).toBe(true);
  });
});

describe("with", () => {
  beforeEach(() => {
    // NOTE: A throwing addon warns in development, the tests below that install one stay quiet.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    // NOTE: A throwing addon warns in development, the tests below that install one stay quiet.
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns a new factory with the addons and leaves the receiver as it is", () => {
    const child = base.with(isLeapYear);

    expect(child).not.toBe(base);
    expect(child("2024-05-15").isLeapYear()).toBe(true);
    expect("isLeapYear" in base("2024-05-15")).toBe(false);
  });

  it("chains, and takes several addons at once", () => {
    const chained = base.with(isLeapYear).with(isDST);
    const together = base.with(isLeapYear, isDST);

    for (const factory of [chained, together]) {
      expect(factory("2024-05-15").isLeapYear()).toBe(true);
      expect(factory("2024-05-15").isDST).toBeTypeOf("function");
    }
    expect(chained).not.toBe(together);
  });

  it("returns the receiver for nothing to install, and ignores what isn't an addon", () => {
    const child = base.with(isLeapYear);

    expect(base.with()).toBe(base);
    expect(base.with(<never>null)).toBe(base);
    expect(child.with(isLeapYear)).toBe(child);
  });

  it("returns the receiver for the same addon with the same config object", () => {
    const options = { rounding: Math.floor };
    const child = base.with([relativeTime, options]);

    expect(child.with([relativeTime, options])).toBe(child);
    expect(child.with([relativeTime, { ...options }])).not.toBe(child);
  });

  it("takes a config only as a tuple, tuples and bare addons mix", () => {
    const seen: unknown[] = [];
    const first = defineAddon<{ option: number }>((config) => seen.push(config));
    const second = defineAddon<undefined>((config) => seen.push(config));
    const options = { option: 1 };

    expect(base.with(second, [first, options], isLeapYear)).not.toBe(base);
    expect(seen).toEqual([undefined, options]);
  });

  it("ignores a bare config object and what isn't an entry, never throws", () => {
    const seen: unknown[] = [];
    const addon = defineAddon<{ option: number } | undefined>((config) => seen.push(config));
    const bare = <never>{ option: 1 };

    // NOTE: The old `with(addon, config)`, the config is no entry and no config is given.
    expect(() => base.with(addon, bare)).not.toThrow();
    expect(seen).toEqual([undefined]);
    seen.length = 0;
    for (const entry of [
      <never>[],
      <never>[bare],
      <never>[bare, addon],
      <never>[null, bare],
      <never>1,
    ]) {
      expect(() => base.with(entry)).not.toThrow();
      expect(base.with(entry)).toBe(base);
    }
    expect(seen).toEqual([]);
    expect(base.with(<never>[addon])).not.toBe(base);
    expect(seen).toEqual([undefined]);
  });

  it("gives a new config to the child only", () => {
    const parent = base.with([relativeTime, { rounding: Math.floor }]);
    const child = parent.with([relativeTime, { rounding: Math.ceil }]);

    expect(parent("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("an hour ago");
    expect(child("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("2 hours ago");
    expect(parent("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("an hour ago");
  });

  it("installs the dependencies first with their default config, and keeps one that is installed", () => {
    const configs: unknown[] = [];
    const dependency = defineAddon<{ option: number } | undefined>((config) => {
      configs.push(config);
    });
    const dependent = defineAddon<undefined>(() => {
      configs.push("dependent");
    }, [dependency]);
    const options = { option: 1 };

    base.with(dependent);
    expect(configs).toEqual([undefined, "dependent"]);

    configs.length = 0;
    base.with([dependency, options]).with(dependent);
    // NOTE: The factory made by the second call installs its whole list again, the dependency
    // keeps the config it had.
    expect(configs).toEqual([options, options, "dependent"]);
    expect(base.with(durationFormat).duration).toBeTypeOf("function");
    expect(base.with(durationFormat).with(duration).with(durationFormat)).toBeTypeOf("function");
  });

  it("an explicit config in the call wins over a dependency and a bare mention, whatever the order", () => {
    const seen: unknown[] = [];
    const cfgAddon = defineAddon<{ option: number } | undefined>((config) => {
      seen.push(config);
    });
    const dependent = defineAddon<undefined>(() => {}, [cfgAddon]);
    const c = { option: 1 };
    const d = { option: 2 };
    const last = () => seen.at(-1);
    const configOf = (factory: typeof base) =>
      (<{ a: readonly (readonly [unknown, unknown])[] }>(
        (<unknown>factory("2024-01-01").constructor)
      )).a.find(([addon]) => addon === cfgAddon)?.[1];

    for (const entries of [
      [dependent, [cfgAddon, c]],
      [[cfgAddon, c], dependent],
      [cfgAddon, [cfgAddon, c]],
      [[cfgAddon, c], cfgAddon],
      [[cfgAddon, c], dependent, cfgAddon],
    ] as const) {
      seen.length = 0;
      base.with(...(<never[]>(<unknown>entries)));
      expect(last()).toBe(c);
      expect(seen.every((config) => config === c)).toBe(true);
    }

    // NOTE: Two explicit configs of one addon in a call, the last wins.
    seen.length = 0;
    base.with([cfgAddon, c], dependent, [cfgAddon, d]);
    expect(last()).toBe(d);

    // NOTE: Across calls, a dependency already installed keeps its config, an explicit one replaces.
    const parent = base.with([cfgAddon, c]);

    expect(configOf(parent.with(dependent))).toBe(c);
    expect(configOf(parent.with([cfgAddon, d]))).toBe(d);
    expect(configOf(parent.with(dependent, [cfgAddon, d]))).toBe(d);
  });

  it("never throws on an entry it can't read", () => {
    const throwing = new Proxy([isLeapYear], {
      get() {
        throw new Error("no");
      },
    });
    const { proxy, revoke } = Proxy.revocable([isLeapYear], {});

    revoke();

    expect(base.with(<never>throwing)).toBe(base);
    expect(base.with(<never>proxy)).toBe(base);
    expect(
      base
        .with(
          <never>throwing,
          isLeapYear
        )("2024-05-15")
        .isLeapYear()
    ).toBe(true);
  });

  it("never throws on an addon whose dependencies it can't read", () => {
    const getter = Object.defineProperty(() => {}, "dependencies", {
      get() {
        throw new Error("no");
      },
    });
    const revokedList = Proxy.revocable([isLeapYear], {});
    const throwingList = new Proxy([isLeapYear], {
      get() {
        throw new Error("no");
      },
    });
    const revokedAddon = Proxy.revocable(() => {}, {});

    revokedList.revoke();
    revokedAddon.revoke();

    for (const addon of [
      getter,
      Object.assign(() => {}, { dependencies: revokedList.proxy }),
      Object.assign(() => {}, { dependencies: throwingList }),
      revokedAddon.proxy,
    ])
      expect(
        base
          .with(
            <never>addon,
            isLeapYear
          )("2024-05-15")
          .isLeapYear()
      ).toBe(true);
  });

  it("wraps once whatever the chain, and leaves the receiver alone", () => {
    const calls: string[] = [];
    const counting = defineAddon<undefined>((_, Class) => {
      const { add } = Class.prototype;

      Class.prototype.add = function (this: yugaType.Yuga, ...args: Parameters<typeof add>) {
        calls.push("add");

        return add.apply(this, args);
      } as typeof add;
    });
    const once = base.with(counting, inputs, duration);
    const chained = base.with(counting).with(isLeapYear).with(inputs).with(duration).with(isDST);
    const run = (factory: typeof once) => {
      calls.length = 0;
      const set = factory("2024-05-15").set({ year: 2025 }).toISOString();
      const added = factory("2024-05-15")
        .add(factory.duration({ days: 1 }))
        .toISOString();

      return [set, added, calls.length];
    };

    expect(run(chained)).toEqual(run(once));
    expect(run(once)[2]).toBeGreaterThan(0);
    // NOTE: The receiver is as it was, its own calls aren't counted by the children's wrappers.
    calls.length = 0;
    base("2024-05-15").add(1, "day");
    expect(calls).toEqual([]);
    expect("isLeapYear" in base("2024-05-15")).toBe(false);
    expect(chained("2024-05-15").isLeapYear()).toBe(true);
  });

  it("never throws, what it can't install is skipped", () => {
    const child = base.with(isLeapYear);
    const itself: Addon<undefined> = defineAddon<undefined>(() => {});
    const loop: Addon<undefined>[] = [];
    const first = defineAddon<undefined>(() => {}, loop);
    const second = defineAddon<undefined>(() => {}, [first]);

    (<{ dependencies?: unknown }>itself).dependencies = [itself];
    loop.push(second);

    expect(base.with(<never>Map)).toBe(base);
    expect(
      base.with(
        <never>class {
          value = 1;
        }
      )
    ).toBe(base);
    expect(
      child.with(
        <never>Map,
        <never>class {
          value = 1;
        }
      )
    ).toBe(child);
    expect(base.with(<never>Object.assign(() => {}, { dependencies: null }))).not.toBe(base);
    expect(base.with(<never>Object.assign(() => {}, { dependencies: 1 }))).not.toBe(base);
    expect(base.with(<never>Object.assign(() => {}, { dependencies: [null, 1, Map] }))).not.toBe(
      base
    );
    expect(base.with(itself)).not.toBe(base);
    expect(base.with(first)).not.toBe(base);
    expect(base.with(first)("2024-05-15").isValid()).toBe(true);
    expect(
      base
        .with(isLeapYear, <never>Map)
        .with(isDST)("2024-05-15")
        .isLeapYear()
    ).toBe(true);
  });

  // NOTE: Node.js only, since Vite replaces `process.env.NODE_ENV` in the browser project.
  it.runIf(node)(
    "says nothing about an addon that throws in production, or without a process",
    () => {
      const warn = vi.mocked(console.warn);
      const thrower = defineAddon<undefined>(() => {
        throw new Error("broken");
      });

      vi.stubEnv("NODE_ENV", "production");
      expect(base.with(thrower)).toBe(base);
      vi.unstubAllEnvs();
      vi.stubGlobal("process", undefined);
      expect(base.with(thrower)).toBe(base);
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it("leaves nothing of an addon that throws, and warns with the addon and the error in development", () => {
    const warn = vi.mocked(console.warn);
    const error = new Error("broken");
    const thrower = defineAddon<undefined>((_, Class, factory) => {
      (<Record<string, unknown>>(<unknown>Class.prototype))["leak"] = () => 1;
      (<Record<string, unknown>>(<unknown>factory))["leakFactory"] = () => 1;
      (<yugaType.Factory<"locales">>(<unknown>factory)).locale("fr");
      throw error;
    });
    const localized = base.with(formatAddon, locales);
    const child = localized.with(thrower, isLeapYear);

    expect("leak" in child("2024-05-15")).toBe(false);
    expect("leakFactory" in child).toBe(false);
    expect(child("2024-05-15").format("YYYY-MM-DD dddd")).toBe("2024-05-15 Wednesday");
    expect(child.locale()).toBe("en");
    expect(child("2024-05-15").isLeapYear()).toBe(true);
    expect(localized.with(thrower)).toBe(localized);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("an addon threw when installed"),
      thrower,
      error
    );
  });

  it("has no format or locale in core, and ignores the locale option without locales", () => {
    expect(typeof (base() as any).format).toBe("undefined");
    expect(typeof (base() as any).locale).toBe("undefined");
    expect(typeof (base as any).locale).toBe("undefined");
    expect((base as any)("2024-05-15", { locale: "fr" }).valueOf()).toBe(
      base("2024-05-15").valueOf()
    );
  });

  it("names a named addon that throws in the warning", () => {
    const warn = vi.mocked(console.warn);
    const broken = defineAddon<undefined>(function broken() {
      throw new Error("broken");
    });

    expect(base.with(broken)).toBe(base);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"broken" threw when installed'),
      broken,
      expect.any(Error)
    );
  });

  it("makes the instances of a factory method belong to its factory", () => {
    const first = base.with(minMax);
    const second = base.with(minMax);
    const early = first("2024-01-01");
    const late = second("2024-06-01");

    for (const result of [first.min(early, late), first.max(early, late)]) {
      expect(result!.constructor).toBe(early.constructor);
    }
    expect(first.max(early, late)!.toISOString()).toBe(late.toISOString());
    expect(first.max(early, late)).not.toBe(late);
    expect(first.min(early, late)).toBe(early);
  });

  it("copies the settings of the receiver, then they are independent", () => {
    const root = base.with(formatAddon, locales);
    const parent = root.with(isLeapYear);

    parent.locale("fr");
    parent.tz.setDefault("Asia/Tokyo");

    const child = parent.with(isDST);

    expect(child.locale()).toBe("fr");
    expect(child("2024-05-15T00:00:00Z").tz()).toBe("Asia/Tokyo");

    child.locale("de");
    child.tz.setDefault("America/New_York");
    parent.locale("es");

    expect(parent.locale()).toBe("es");
    expect(child.locale()).toBe("de");
    expect(child("2024-05-15").locale()).toBe("de");
    expect(parent("2024-05-15").locale()).toBe("es");
    expect(parent("2024-05-15T00:00:00Z").tz()).toBe("Asia/Tokyo");
    expect(child("2024-05-15T00:00:00Z").tz()).toBe("America/New_York");
    // NOTE: Not the root's.
    expect(root.locale()).toBe("en");
  });

  it("shares the registered locales, and keeps the current locale per factory", () => {
    const root = base.with(formatAddon, locales);
    const first = root.with(isLeapYear);
    const second = root.with(isDST);

    first.locale({ ...first.en, name: "with-test" }, undefined, true);

    expect(second.locale("with-test", undefined, true)).toBe("with-test");
    expect(second.locales["with-test"]).toBe(first.locales["with-test"]);
    expect(first.locale()).toBe("en");

    first.locale("with-test");

    expect(first.locale()).toBe("with-test");
    expect(second.locale()).toBe("en");
    expect(first("2024-05-15").locale()).toBe("with-test");
    expect(second("2024-05-15").locale()).toBe("en");
  });

  it("compares across factories, and every instance is a yuga", () => {
    const first = base.with(isLeapYear, diff, bounds);
    const second = base.with(isDST, bounds);
    const a = first("2024-05-15T10:00:00Z");
    const b = second("2024-05-16T10:00:00Z");

    expect(a.isBefore(b)).toBe(true);
    expect(b.isAfter(a)).toBe(true);
    expect(a.isSame(second("2024-05-15T10:00:00Z"))).toBe(true);
    expect(a.diff(b, "day")).toBe(-1);
    expect(first.isYuga(b)).toBe(true);
    expect(second.isYuga(a)).toBe(true);
    expect(base.isYuga(a)).toBe(true);
    expect(base.isYuga(null)).toBe(false);
  });

  it("returns the instances of the receiver's factory, and moves an instance with the factory call", () => {
    const first = base.with(isLeapYear, diff);
    const second = base.with(isDST);
    const a = first("2024-05-15T10:00:00Z");
    const moved = second(a);

    expect(a.add(1, "day").constructor).toBe(a.constructor);
    expect(a.diff(second("2024-05-14T10:00:00Z"))).toBeGreaterThan(0);
    expect(moved.constructor).toBe(second("2024-05-15").constructor);
    expect(moved.constructor).not.toBe(a.constructor);
    expect(moved.toISOString()).toBe(a.toISOString());
  });

  it("makes the instances of a factory a plain subclass of core's: 2 levels of prototypes, own statics", () => {
    const child = base.with(isLeapYear);
    const instance = child("2024-05-15");
    const Core = <typeof Object>Object.getPrototypeOf(instance.constructor);
    const proto = Object.getPrototypeOf(instance);

    expect(instance instanceof Core).toBe(true);
    expect(Object.getPrototypeOf(proto)).toBe(Core.prototype);
    expect(Object.getPrototypeOf(Core.prototype)).toBe(Object.prototype);
    expect(Object.hasOwn(proto, "constructor")).toBe(true);
    expect(Object.keys(instance)).toEqual(Object.keys(base("2024-05-15")));
    const later = instance.add(1, "day").add(1, "month");
    expect([later.month(), later.date()]).toEqual([5, 16]);
  });
});

describe("Format parsing", () => {
  beforeEach(() => {
    // NOTE: The fields a format omits default to parts of now.
    vi.useFakeTimers({ now: new Date(2026, 11, 1, 15, 30, 45, 500) });

    return () => vi.useRealTimers();
  });

  const cases: [string, string][] = [
    ["10:20", "HH:mm"],
    ["10:20:30.040", "HH:mm:ss.SSS"],
    ["05", "MM"],
    ["2023", "YYYY"],
    ["15", "DD"],
    ["2023 15", "YYYY DD"],
    ["2023-05", "YYYY-MM"],
    ["05-15", "MM-DD"],
    ["3", "Q"],
    ["2024 3", "YYYY Q"],
    ["99", "YY"],
    ["2024-05-15", "YYYY-MM-DD"],
    ["2024-05-15 extra", "YYYY-MM-DD"],
    ["15/05/2024 03:15 PM", "DD/MM/YYYY hh:mm A"],
    ["2024-05-15T10:20:30+02:00", "YYYY-MM-DDTHH:mm:ssZ"],
    ["2024-05-15T10:20:30-0530", "YYYY-MM-DDTHH:mm:ssZZ"],
    ["2024-05-15T10:20:30Z", "YYYY-MM-DDTHH:mm:ssZ"],
    ["2024-05-15T10:20:30.123+00:00", "YYYY-MM-DDTHH:mm:ss.SSSZ"],
    ["15 May 2024", "D MMM YYYY"],
    ["15 May 2024", "D MMMM YYYY"],
    ["15 September 2024", "D MMMM YYYY"],
    ["Dec 31 1999 23:59", "MMM DD YYYY HH:mm"],
    ["May 15th, 2024", "MMMM Do, YYYY"],
    ["1st 2024-02", "Do YYYY-MM"],
    ["22nd", "Do"],
    ["1715767230", "X"],
    ["1715767230.5", "X"],
    ["1715767230040", "x"],
    ["Q3 2024", "[Q]Q YYYY"],
    ["at 10:20", "[at] HH:mm"],
    // NOTE: DST in New York, 02:30 doesn't exist on 2024-03-10.
    ["2024-03-10 02:30", "YYYY-MM-DD HH:mm"],
  ];

  it.each(cases)("should parse %j as %j the same as Day.js and Moment.js", (value, format) => {
    const instance = yuga(value, format);

    expect(+instance).toBe(+dayjs(value, format));
    expect(+instance).toBe(+moment(value, format));
  });

  // NOTE: The fields a format omits are now's in UTC, the same as Moment.js. Day.js reads them in the
  // system's time zone, a day apart when the system's date isn't UTC's (Pago Pago's afternoon, New
  // York's evening): it's compared when they're the same.
  it.each(cases)(
    "should parse %j as %j in UTC the same as Day.js and Moment.js",
    (value, format) => {
      // NOTE: A frozen now, the dates the libraries read and the choice below are the same one.
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2024-05-15T12:00:00Z"));
      onTestFinished(() => {
        vi.useRealTimers();
      });

      const now = new Date();
      const sameDate = now.getDate() === now.getUTCDate() && now.getMonth() === now.getUTCMonth();

      expect(+yuga(value, { format, utc: true })).toBe(+moment.utc(value, format));
      expect(+yuga(value, { format, utc: true })).toBe(
        sameDate ? +dayjs.utc(value, format) : +moment.utc(value, format)
      );
    }
  );

  it("should parse the default format through the parser", () => {
    expect(+yuga("2024-05-15T10:20:30+02:00", yuga.$.format)).toBe(
      Date.UTC(2024, 4, 15, 8, 20, 30)
    );
    // NOTE: An offset is a moment, the time zone of the instance doesn't change it.
    expect(+yuga("2024-05-15T10:20:30+02:00", { format: yuga.$.format, zone: "Asia/Tokyo" })).toBe(
      Date.UTC(2024, 4, 15, 8, 20, 30)
    );
  });

  it("should read month names case-insensitively, short or long (the same as Moment.js)", () => {
    for (const value of ["15 may 2024", "15 MAY 2024", "15 Sep 2024", "15 september 2024"]) {
      expect(+yuga(value, "D MMM YYYY")).toBe(+moment(value, "D MMM YYYY"));
      expect(+yuga(value, "D MMMM YYYY")).toBe(+moment(value, "D MMMM YYYY"));
    }
  });

  it("should read month names of the locale the same as Moment.js", () => {
    for (const value of ["15 mai 2024", "1 févr. 2024", "31 décembre 1999", "3 août 2024"]) {
      for (const format of ["D MMMM YYYY", "D MMM YYYY"]) {
        const instance = yuga(value, format, "fr");

        expect(+instance).toBe(+moment(value, format, "fr"));
        expect(instance.locale()).toBe("fr");
      }
    }
    yuga.locale("fr");
    expect(+yuga("15 mai 2024", "D MMMM YYYY")).toBe(+moment("15 mai 2024", "D MMMM YYYY", "fr"));
  });

  it("should be invalid when the string doesn't match, the same as Day.js", () => {
    for (const [value, format] of [
      ["15 Foo 2024", "D MMM YYYY"],
      ["nope", "HH:mm"],
    ] as const) {
      expect(yuga(value, format).isValid()).toBe(false);
      expect(dayjs(value, format).isValid()).toBe(false);
    }
    expect(yuga("constructor", "constructor").isValid()).toBe(false);
  });

  it("should match the separators of the format (Day.js and Moment.js skip them)", () => {
    // NOTE: Intentional, the separators are literal text of the regex.
    expect(yuga("2024/05/15", "YYYY-MM-DD").isValid()).toBe(false);
    expect(dayjs("2024/05/15", "YYYY-MM-DD").isValid()).toBe(true);
    expect(moment("2024/05/15", "YYYY-MM-DD").isValid()).toBe(true);
  });

  it("should keep years 0-99 as written", () => {
    // NOTE: Intentional, Day.js reads them as 1900-1999.
    expect(yuga("0050-03-01", "YYYY-MM-DD").year()).toBe(50);
    expect(+yuga("0050-03-01Z", "YYYY-MM-DDZ")).toBe(+moment.utc("0050-03-01", "YYYY-MM-DD"));
  });
});

describe("Locale on instances", () => {
  it("should default to the global locale at creation, the same as Day.js", () => {
    const before = yuga("2024-05-15");

    yuga.locale("fr");
    dayjs.locale("fr");

    try {
      expect(before.locale()).toBe("en");
      expect(yuga("2024-05-15").locale()).toBe("fr");
      expect(
        (<yugaType.Yuga<"locales">>(
          (<yugaType.YugaClass>yuga().constructor).create(0, undefined)
        )).locale()
      ).toBe("fr");
      expect(yuga("2024-05-15").format("dddd")).toBe("mercredi");
    } finally {
      dayjs.locale("en");
    }
  });

  it("should carry the locale through every derived instance", () => {
    const instance = yuga("2024-05-15 10:20").locale("fr");
    const derived = [
      instance.clone(),
      instance.set("month", 0),
      instance.year(2020),
      instance.add(1, "d"),
      instance.subtract(1, "M"),
      instance.startOf("week"),
      instance.endOf("year"),
      instance.tz("Asia/Tokyo"),
      instance.utc(),
      instance.local(),
      instance.locale("xx-unknown-!"),
      yuga(instance),
    ];

    for (const result of derived) expect(result.locale()).toBe("fr");
    expect(yuga(instance, { locale: "de" }).locale()).toBe("de");
  });

  it("should not change the instance nor the global locale", () => {
    const instance = yuga("2024-05-15");
    const french = instance.locale("fr");

    expect(instance.locale()).toBe("en");
    expect(french.locale()).toBe("fr");
    expect(yuga.locale()).toBe("en");
    expect(+french).toBe(+instance);
  });

  it("should register a locale object on the instance", () => {
    const custom = { ...yuga.en, name: "custom-weeks", weekStart: 3 };

    expect(yuga("2024-05-13").locale(custom).startOf("week").date()).toBe(8);
    expect(yuga("2024-05-13").locale("other", custom).locale()).toBe("other");
  });

  it("should start weeks on the locale's week start the same as Day.js", () => {
    for (const date of ["2024-05-12", "2024-05-13", "2024-05-18 23:00", "2024-12-31"]) {
      expect(+yuga(date).startOf("week")).toBe(+dayjs(date).startOf("week"));
      expect(+yuga(date).locale("en-gb").startOf("week")).toBe(
        +dayjs(date).locale(enGb).startOf("week")
      );
      expect(+yuga(date).locale("en-gb").endOf("week")).toBe(
        +dayjs(date).locale(enGb).endOf("week")
      );
      expect(yuga(date).locale("en-gb").isSame("2024-05-19", "week")).toBe(
        dayjs(date).locale(enGb).isSame("2024-05-19", "week")
      );
    }
  });

  it("should keep ISO weeks on Monday whatever the locale", () => {
    expect(+yuga("2024-05-19").startOf("isoWeek")).toBe(+moment("2024-05-19").startOf("isoWeek"));
    expect(yuga("2024-05-19").locale("ar").week()).toBe(moment("2024-05-19").isoWeek());
  });
});

// NOTE: The unit of an instant in the system's wall clock, from Temporal: two instants are in the
// same unit if their keys are equal. Where an offset change splits a unit, the wall clock bounds it
// (#267), the days and weeks are the plain dates, the hour is its floor in the zone.
const unitKey = (value: number, unit: "y" | "Q" | "M" | "w" | "isoWeek" | "d" | "h") => {
  const zoned = Temporal.Instant.fromEpochMilliseconds(value).toZonedDateTimeISO(
    Temporal.Now.timeZoneId()
  );
  const date = zoned.toPlainDate();

  switch (unit) {
    case "y":
      return `${date.year}`;
    case "Q":
      return `${date.year}-${Math.ceil(date.month / 3)}`;
    case "M":
      return `${date.year}-${date.month}`;
    case "w":
      return date.subtract({ days: date.dayOfWeek % 7 }).toString();
    case "isoWeek":
      return date.subtract({ days: date.dayOfWeek - 1 }).toString();
    case "d":
      return date.toString();
    case "h": {
      const floor = zoned.round({ smallestUnit: "hour", roundingMode: "floor" }).epochMilliseconds;
      const transition = Temporal.Instant.fromEpochMilliseconds(value + 1)
        .toZonedDateTimeISO(zoned.timeZoneId)
        .getTimeZoneTransition("previous")?.epochMilliseconds;
      // NOTE: The wall-clock hour of an instant, as a number of hours.
      const hourOf = (ms: number) =>
        Math.floor(
          (ms +
            Temporal.Instant.fromEpochMilliseconds(ms).toZonedDateTimeISO(zoned.timeZoneId)
              .offsetNanoseconds /
              1e6) /
            36e5
        );

      // NOTE: Temporal's floor, but a transition is the start of the hour when the floor is after
      // the instant, as a gap moves the floor forward (03:45 where Chatham skipped from 02:45 floors
      // to 04:00), or when the wall clock changes hour there (back from 03:45 to 02:45 in Chatham).
      // One that stays in the hour isn't (back from 02:00 to 01:30 on Lord Howe).
      return transition !== undefined &&
        transition > (floor > value ? -Infinity : floor) &&
        (floor > value || hourOf(transition - 1) !== hourOf(transition))
        ? `${transition}`
        : `${floor}`;
    }
  }
};

describe("Comparisons", () => {
  const values = ["2024-05-15 10:20", "2024-05-12", "2024-05-18 23:59:59.999", "2024-03-10 03:00"];
  const others = [
    "2024-05-15",
    "2024-05-12 00:00",
    "2024-05-11 23:59:59.999",
    "2024-05-19",
    "2024-06-01",
    "2024-03-10 01:59",
    "2023-12-31",
    1715767230040,
    new Date(2024, 4, 15, 10, 20),
  ];
  const units = [undefined, "ms", "s", "m", "h", "d", "D", "w", "week", "M", "y"] as const;

  it.each(values)("should compare %s the same as Day.js", (value) => {
    const instance = yuga(value);
    const expected = dayjs(value);

    for (const other of others) {
      for (const unit of units) {
        expect(instance.isSame(other, unit)).toBe(expected.isSame(other, unit));
        expect(instance.isBefore(other, unit)).toBe(expected.isBefore(other, unit));
        expect(instance.isAfter(other, unit)).toBe(expected.isAfter(other, unit));
      }
    }
  });

  it.each(values)("should compare %s inclusively the same as Moment.js", (value) => {
    for (const other of others) {
      for (const unit of ["ms", "h", "d", "w", "isoWeek", "M", "Q", "y"] as const) {
        expect(yuga(value).isSameOrBefore(other, unit)).toBe(
          moment(value).isSameOrBefore(other, unit)
        );
        expect(yuga(value).isSameOrAfter(other, unit)).toBe(
          moment(value).isSameOrAfter(other, unit)
        );
      }
    }
  });

  it("should compare in the instance's time zone the same as Day.js", () => {
    const instance = yuga("2024-05-15T23:30:00Z", { utc: true });
    const expected = dayjs.utc("2024-05-15T23:30:00Z");

    for (const other of ["2024-05-15T00:00:00Z", "2024-05-16T00:00:00Z", "2024-05-15 22:00"]) {
      for (const unit of ["d", "M", "w"] as const) {
        expect(instance.isSame(other, unit)).toBe(expected.isSame(other, unit));
        expect(instance.isBefore(other, unit)).toBe(expected.isBefore(other, unit));
        expect(instance.isAfter(other, unit)).toBe(expected.isAfter(other, unit));
      }
    }
  });

  // NOTE: 1874 to 2070, where a time zone's local mean time has an offset in seconds (New York's
  // before 1883). The examples are every hour of 2024's DST days in New York (in the system's time
  // zone, the days around), and the day New York left local mean time.
  test.prop([fc.integer({ min: -3e12, max: 3.17e12 })], {
    numRuns: 200,
    examples: [
      ...Array.from({ length: 48 }, (_, hour) => [+new Date(2024, 2, 9, hour, 30)] as [number]),
      ...Array.from({ length: 48 }, (_, hour) => [+new Date(2024, 10, 2, hour, 30)] as [number]),
      [+new Date(1883, 10, 18, 11)],
      [+new Date(1883, 10, 18, 13)],
    ],
  })("should bound isSame by startOf and endOf, across DST and local mean time", (epoch) => {
    for (const unit of ["y", "Q", "M", "w", "isoWeek", "d", "h"] as const) {
      const instance = yuga(epoch);
      const start = +instance.startOf(unit);
      const end = +instance.endOf(unit);

      expect([instance.isSame(start, unit), instance.isSame(end, unit)]).toEqual([true, true]);
      expect([instance.isSame(start - 1, unit), instance.isSame(end + 1, unit)]).toEqual([
        false,
        false,
      ]);

      for (const other of [start - 1, start, end, end + 1, epoch + 36e5, epoch - 36e5])
        expect(instance.isSame(other, unit), `${unit} ${other}`).toBe(
          unitKey(epoch, unit) === unitKey(other, unit)
        );
    }
  });

  it("should tell the short hour of a gap in Chatham from the next in isSame", () => {
    // NOTE: Chatham skipped from 02:45 to 03:45 on 1979-10-28: its hour of 03:00 is 15 minutes long.
    const short = yuga.tz("1979-10-28 03:45", "Pacific/Chatham");
    const next = yuga.tz("1979-10-28 04:00", "Pacific/Chatham");

    expect(+short.startOf("hour")).toBe(+short);
    expect(+short.endOf("hour")).toBe(+next - 1);
    expect(short.isSame(next, "hour")).toBe(false);
    expect(short.isSame(+next - 1, "hour")).toBe(true);
    expect(next.isSame(+short, "hour")).toBe(false);
  });

  it("should be false for invalid instances", () => {
    for (const method of [
      "isSame",
      "isBefore",
      "isAfter",
      "isSameOrBefore",
      "isSameOrAfter",
    ] as const) {
      expect(yuga(null)[method]("2024-05-15", "d")).toBe(false);
      expect(yuga("2024-05-15")[method](null, "d")).toBe(false);
      expect(yuga(null)[method](null)).toBe(false);
    }
  });
});

describe("Time zones", () => {
  const zones = ["Asia/Tokyo", "Europe/Berlin", "America/St_Johns", "Australia/Lord_Howe", "UTC"];

  it.each(zones)("should create wall clocks in %s the same as Temporal", (zone) => {
    for (const wall of ["2024-05-15 10:20", "2024-03-31 02:30", "2024-10-27 02:30", "2024-01-01"]) {
      const expected = Temporal.PlainDateTime.from(wall.replace(" ", "T")).toZonedDateTime(zone);
      const instance = yuga.tz(wall, zone);

      expect(+instance).toBe(expected.epochMilliseconds);
      expect(instance.tz()).toBe(zone);
      expect(instance.hour()).toBe(expected.hour);
      expect(instance.utcOffset()).toBe(Math.round(expected.offsetNanoseconds / 9e11) * 15);
      expect(instance.format()).toBe(
        `${expected.toPlainDateTime().toString({ smallestUnit: "second" })}${zone === "UTC" ? "Z" : expected.offset.slice(0, 6)}`
      );
    }
  });

  it.each(zones)("should create wall clocks in %s with a format", (zone) => {
    const expected = Temporal.PlainDateTime.from("2024-05-15T10:20").toZonedDateTime(zone);

    expect(+yuga.tz("15/05/2024 10:20", "DD/MM/YYYY HH:mm", zone)).toBe(expected.epochMilliseconds);
  });

  it.each(zones)("should keep moments in %s", (zone) => {
    for (const value of [
      "2024-05-15T10:20:30Z",
      "2024-05-15T10:20:30+02:00",
      1715767230040,
      new Date(1715767230040),
      Temporal.Instant.from("2024-05-15T10:20:30Z"),
    ]) {
      const instance = yuga.tz(value, zone);

      expect(+instance).toBe(+yuga(value));
      expect(instance.$T?.equals(yuga(value).toTemporal()!.withTimeZone(zone))).toBe(true);
    }
  });

  it.each(zones)("should convert to %s the same as Temporal", (zone) => {
    for (const iso of [
      "2024-05-15T10:20:30.040Z",
      "2024-03-31T01:00:00Z",
      "2024-11-03T06:30:00Z",
    ]) {
      const instance = yuga(iso).tz(zone);
      const expected = Temporal.Instant.from(iso).toZonedDateTimeISO(zone);

      expect(+instance).toBe(expected.epochMilliseconds);
      expect([
        instance.year(),
        instance.month(),
        instance.date(),
        instance.hour(),
        instance.minute(),
      ]).toEqual([expected.year, expected.month - 1, expected.day, expected.hour, expected.minute]);
      expect(instance.toTemporal()!.equals(expected)).toBe(true);
    }
  });

  it.each(zones)("should keep the local time converting to %s", (zone) => {
    const instance = yuga("2024-05-15 10:20").tz(zone, true);
    const expected = Temporal.PlainDateTime.from("2024-05-15T10:20").toZonedDateTime(zone);

    expect(+instance).toBe(expected.epochMilliseconds);
    expect(instance.hour()).toBe(10);
  });

  it("should get the time zone of the instance", () => {
    expect(yuga().tz()).toBe(Temporal.Now.timeZoneId());
    expect(yuga().utc().tz()).toBe("UTC");
    expect(yuga.tz(0, "asia/tokyo").tz()).toBe("Asia/Tokyo");
    expect(yuga.tz(0, "+05:30").utcOffset()).toBe(330);
  });

  it("should convert to UTC and back to the system's time zone the same as Day.js", () => {
    const value = "2024-05-15 10:20:30.040";
    const instance = yuga(value).utc();
    // NOTE: The wall clock in the system's time zone, the same one the string is read in.
    const local = Temporal.PlainDateTime.from("2024-05-15T10:20:30.040").toZonedDateTime(
      Temporal.Now.timeZoneId()
    );

    expect(+instance).toBe(local.epochMilliseconds);
    const inUtc = local.withTimeZone("UTC");

    expect(instance.format()).toBe(
      inUtc.toString({ timeZoneName: "never", smallestUnit: "second" }).replace(/\+00:00$/, "Z")
    );
    expect(instance.hour()).toBe(inUtc.hour);
    expect(+yuga(value).utc(true)).toBe(Date.UTC(2024, 4, 15, 10, 20, 30, 40));
    expect(instance.local().$z).toBeUndefined();
    expect(instance.local().format()).toBe(
      local.toString({ timeZoneName: "never", smallestUnit: "second" })
    );
  });

  it("should be invalid for unknown time zones, where Temporal throws", () => {
    expect(yuga.tz("2024-05-15", "Mars/Olympus").isValid()).toBe(false);
    expect(yuga().tz("Mars/Olympus").isValid()).toBe(false);
    expect(() => Temporal.Now.zonedDateTimeISO("Mars/Olympus")).toThrow(RangeError);
  });

  it("should keep invalid instances invalid", () => {
    expect(yuga(null).tz("Asia/Tokyo").isValid()).toBe(false);
    expect(yuga(null).tz("Asia/Tokyo", true).isValid()).toBe(false);
    expect(yuga.tz(null, "Asia/Tokyo").isValid()).toBe(false);
    expect(yuga(null).tz("Asia/Tokyo").utcOffset()).toBeNaN();
  });

  it("should read offsets without building the zoned date time", () => {
    const berlin = yuga.tz("2024-05-15 10:20", "Europe/Berlin");

    expect(berlin.utcOffset()).toBe(120);
    expect(berlin.format("Z ZZ")).toBe("+02:00 +0200");
    expect(cache(berlin)).toBeUndefined();
  });
});

describe("Temporal conversions", () => {
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.040+09:00[Asia/Tokyo]");

  it("should convert to a zoned date time", () => {
    expect(yuga(zoned).toTemporal()).toBe(zoned);
    // NOTE: The system's time zone (`TZ`, `YUGA_TZ` in the nightly run).
    expect(yuga("2024-05-15 10:20").toTemporal()!.toString()).toBe(
      Temporal.PlainDateTime.from("2024-05-15T10:20")
        .toZonedDateTime(Temporal.Now.timeZoneId())
        .toString()
    );
    expect(yuga("2024-05-15 10:20", { utc: true }).toTemporal()!.timeZoneId).toBe("UTC");
  });

  it("should convert to an instant", () => {
    expect(yuga(zoned).toInstant()!.equals(zoned.toInstant())).toBe(true);
    expect(yuga(1715767230040).toInstant()!.epochMilliseconds).toBe(1715767230040);
  });

  it("should convert to a plain date in the instance's time zone", () => {
    expect(yuga(zoned).toPlainDate()!.equals(zoned.toPlainDate())).toBe(true);
    // NOTE: 2024-05-15T01:00Z is still May 14th in New York.
    expect(yuga.tz("2024-05-15T01:00:00Z", "America/New_York").toPlainDate()!.toString()).toBe(
      "2024-05-14"
    );
    expect(yuga("0050-01-31").toPlainDate()!.toString()).toBe("0050-01-31");
  });

  it("should be null when invalid", () => {
    expect(yuga(null).toTemporal()).toBeNull();
    expect(yuga(null).toInstant()).toBeNull();
    expect(yuga(null).toPlainDate()).toBeNull();
  });

  it("should round trip through Temporal", () => {
    const instance = yuga("2024-05-15 10:20:30.040");

    expect(+yuga(instance.toTemporal())).toBe(+instance);
    expect(+yuga(instance.toInstant())).toBe(+instance);
    expect(+yuga(instance.toPlainDate())).toBe(+instance.startOf("day"));
  });
});

describe("toISOString, toJSON and toString", () => {
  it("should write the UTC ISO string with milliseconds", () => {
    expect(base.utc("2024-05-15T10:20:30.040").toISOString()).toBe("2024-05-15T10:20:30.040Z");
    expect(base.tz("2024-05-15 10:20", "Asia/Tokyo").toISOString()).toBe(
      "2024-05-15T01:20:00.000Z"
    );
    expect(base(0).toISOString()).toBe("1970-01-01T00:00:00.000Z");
  });

  it("should write signed, padded years like Date", () => {
    expect(base(Date.UTC(-1, 0, 1)).toISOString()).toBe(new Date(Date.UTC(-1, 0, 1)).toISOString());
    expect(base(8.64e15).toISOString()).toBe(new Date(8.64e15).toISOString());
    expect(base(-8.64e15).toISOString()).toBe(new Date(-8.64e15).toISOString());
  });

  it("should keep the offset with keepOffset", () => {
    expect(base.tz("2024-05-15 12:00", "Europe/Paris").toISOString(true)).toBe(
      "2024-05-15T12:00:00.000+02:00"
    );
    expect(base.tz("2024-05-15 12:00", "America/New_York").toISOString(true)).toBe(
      "2024-05-15T12:00:00.000-04:00"
    );
  });

  it("should be Invalid Date, not a throw, when invalid", () => {
    expect(base("garbage").toISOString()).toBe("Invalid Date");
    expect(base("garbage").toISOString(true)).toBe("Invalid Date");
  });

  it("should serialize to JSON, null when invalid", () => {
    expect(JSON.stringify({ at: base.utc("2024-05-15") })).toBe(
      '{"at":"2024-05-15T00:00:00.000Z"}'
    );
    expect(base("garbage").toJSON()).toBeNull();
    expect(JSON.stringify(base("garbage"))).toBe("null");
  });

  it("should write toString with the numeric offset, never the zone's name", () => {
    expect(String(base.tz("2026-12-21 10:00", "Asia/Jerusalem"))).toBe(
      "Mon Dec 21 2026 10:00:00 GMT+0200"
    );
    expect(`${base.tz("2024-05-15 12:00", "America/New_York")}`).toBe(
      "Wed May 15 2024 12:00:00 GMT-0400"
    );
    expect(base.tz(Date.UTC(-1, 0, 1), "UTC").toString()).toBe(
      "Fri Jan 01 -0001 00:00:00 GMT+0000"
    );
    expect(base("garbage").toString()).toBe("Invalid Date");
  });

  it("should write toString the same as Date up to the zone's name, in the system's zone", () => {
    for (const value of [0, Date.UTC(2024, 4, 15, 10, 20, 30), Date.UTC(2026, 11, 21)]) {
      expect(base(value).toString()).toBe(new Date(value).toString().replace(/ \(.*\)$/, ""));
    }
  });
});

describe("Inspect", () => {
  it("should print instances readably in Node.js", () => {
    const system = Temporal.Now.timeZoneId();
    const offset =
      Temporal.PlainDateTime.from("2024-05-15T10:20:30.040").toZonedDateTime(system).offset;

    expect(inspect(yuga("2024-05-15 10:20:30.040"))).toBe(
      `Yuga<2024-05-15T10:20:30.040${offset} ${system}>`
    );
    expect(inspect(yuga.tz("2024-05-15 10:20", "Asia/Kolkata"))).toBe(
      "Yuga<2024-05-15T10:20:00.000+05:30 Asia/Kolkata>"
    );
    expect(inspect(yuga(null))).toBe(`Yuga<Invalid Date ${system}>`);
    expect(inspect(yuga("2024-05-15", { utc: true }))).toBe(
      "Yuga<2024-05-15T00:00:00.000+00:00 UTC>"
    );
  });

  it("should not be an own property", () => {
    expect(Object.keys(yuga())).toEqual(["$e", "$z", "$l", "$k", "$d", "$c", "$w"]);
  });
});

describe("Methods", () => {
  it("should add, subtract, start and end through the instance the same as Day.js", () => {
    const value = "2024-01-31 10:20:30.040";

    expect(+yuga(value).add(1, "M")).toBe(+dayjs(value).add(1, "M"));
    expect(+yuga(value).subtract(2, "week")).toBe(+dayjs(value).subtract(2, "week"));
    expect(+yuga(value).startOf("year")).toBe(+dayjs(value).startOf("year"));
    expect(+yuga(value).endOf("month")).toBe(+dayjs(value).endOf("month"));
  });

  it("should diff through the instance the same as Day.js", () => {
    expect(yuga("2024-05-15").diff("2024-01-31", "M", true)).toBe(
      dayjs("2024-05-15").diff("2024-01-31", "M", true)
    );
    expect(yuga("2024-05-15").diff(yuga("2024-05-14"), "h")).toBe(24);
    expect(yuga("2024-02-29").diff("2024-01-31", "M", { exact: true })).toBe(1);
  });

  it("should format through the instance the same as Day.js", () => {
    expect(yuga("2024-05-15 10:20").format()).toBe(dayjs("2024-05-15 10:20").format());
    expect(yuga("2024-05-15 10:20").format("")).toBe(dayjs("2024-05-15 10:20").format(""));
    expect(yuga("2024-05-15 10:20").format("dddd, MMMM D")).toBe(
      dayjs("2024-05-15 10:20").format("dddd, MMMM D")
    );
  });
});

const floor = { rounding: Math.floor };
const ceil = { rounding: Math.ceil };
type Probe = { (parsable?: unknown): { option(): number | null; mark?(): string } };
// NOTE: What a config does, through the factory: `from` rounds as the config says.
const from = (factory: unknown) =>
  (<{ (p: string): { from(o: string): string } }>factory)("2024-05-15T10:00:00Z").from(
    "2024-05-15T11:40:00Z"
  );
const optionAddon = defineAddon<{ option: number } | undefined>((config, Class) => {
  (<{ option(): number | null }>(<unknown>Class.prototype)).option = () => config?.option ?? null;
});
const dependent = defineAddon<undefined>(() => {}, [optionAddon]);
const option = (factory: unknown) => (<Probe>(<unknown>factory))("2024-05-15").option();
const markOf = (factory: unknown) => (<Probe>(<unknown>factory))("2024-05-15").mark?.();
const marking = (mark: string) =>
  defineAddon<undefined>((_, Class) => {
    (<{ mark(): string }>(<unknown>Class.prototype)).mark = () => mark;
  });

describe("combining factories", () => {
  it("with(factory) has the addons of both, as the two built in a row", () => {
    const a = base.with(isLeapYear);
    const b = base.with(isDST);
    const both = a.with(b);

    expect(both("2024-05-15").isLeapYear()).toBe(true);
    expect(both("2024-05-15", { utc: true }).isDST()).toBe(false);
    expect(Object.keys(Object.getPrototypeOf(both("2024-05-15")))).toEqual(
      Object.keys(Object.getPrototypeOf(a.with(isDST)("2024-05-15")))
    );
    expect(a("2024-05-15")).not.toHaveProperty("isDST");
  });

  it("with(factory) keeps the config the addon has in the given factory", () => {
    expect(from(base.with(isLeapYear).with(base.with([relativeTime, floor])))).toBe("an hour ago");
    expect(from(base.with(isLeapYear).with(base.with([relativeTime, ceil])))).toBe("2 hours ago");
  });

  it("with(factory) takes the config of the given factory over the one it has, not the other way", () => {
    const a = base.with([relativeTime, floor]);
    const b = base.with([relativeTime, ceil]);

    expect(from(a.with(b))).toBe("2 hours ago");
    expect(from(b.with(a))).toBe("an hour ago");
  });

  it("with(factory) lets the later addon replace the method of the earlier one", () => {
    const a = base.with(marking("a"));
    const b = base.with(marking("b"));

    expect(markOf(a.with(b))).toBe("b");
    expect(markOf(b.with(a))).toBe("a");
  });

  it("with(factory) mixes with addons and tuples in one call", () => {
    const both = base.with(isLeapYear).with(base.with(isDST), minMax, [relativeTime, ceil]);

    expect(both("2024-05-15").isLeapYear()).toBe(true);
    expect(both("2024-05-15", { utc: true }).isDST()).toBe(false);
    expect(both.min).toBeTypeOf("function");
    expect(from(both)).toBe("2 hours ago");
  });

  it("with(factory) of a factory that has nothing new returns the factory itself", () => {
    const a = base.with(isLeapYear, isDST);

    expect(a.with(a)).toBe(a);
    expect(a.with(base.with(isDST))).toBe(a);
    expect(a.with(base)).toBe(a);
    expect(base.with(base)).toBe(base);
  });

  it("with(factory) of a factory with addons gives them to a factory with none", () => {
    expect(base.with(base.with(isLeapYear))("2024-05-15").isLeapYear()).toBe(true);
  });

  it("with(factory) leaves both factories as they are", () => {
    const a = base.with(isLeapYear);
    const b = base.with(isDST);

    a.with(b);
    expect(a("2024-05-15")).not.toHaveProperty("isDST");
    expect(b("2024-05-15")).not.toHaveProperty("isLeapYear");
  });

  it("with(factory) takes a factory made from a factory made from a factory", () => {
    const deep = base.with(isLeapYear).with(isDST).with(minMax);
    const day = base.with(deep)("2024-05-15", { utc: true });

    expect(day.isLeapYear()).toBe(true);
    expect(day.isDST()).toBe(false);
    expect(base.with(deep).min).toBeTypeOf("function");
  });

  it("with(factory) takes the addons of a factory that left out one that threw", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const thrower = defineAddon<undefined>(() => {
      throw new Error("x");
    });
    const b = base.with(isDST, thrower, isLeapYear);
    const day = base.with(b)("2024-05-15", { utc: true });

    expect(day.isLeapYear()).toBe(true);
    expect(day.isDST()).toBe(false);
  });

  it("with(factory) never throws for a function that is not a factory", () => {
    const a = base.with(isLeapYear);
    const fake = Object.assign(() => {}, { a: [[isDST, undefined]], f: base });
    const bound = base.with(isDST).bind(null);
    const proxied = new Proxy(base.with(isDST), {});
    const revoked = Proxy.revocable(() => {}, {});

    revoked.revoke();
    for (const entry of [
      fake,
      bound,
      proxied,
      revoked.proxy,
      new Proxy(
        {},
        {
          getPrototypeOf() {
            throw new Error("x");
          },
        }
      ),
      {
        get a() {
          throw new Error("x");
        },
      },
    ]) {
      expect(() => a.with(<never>entry)).not.toThrow();
      expect(a.with(<never>entry)("2024-05-15")).not.toHaveProperty("isDST");
    }
  });

  it("a factory called with a factory is the same as with(factory)", () => {
    const a = base.with(isLeapYear);
    const b = base.with([relativeTime, floor]);

    expect(from(a(b))).toBe("an hour ago");
    expect(a(b)("2024-05-15").isLeapYear()).toBe(true);
    expect(from(base.with([relativeTime, floor])(base.with([relativeTime, ceil])))).toBe(
      "2 hours ago"
    );
  });

  it("a factory called with itself, the root or one with nothing new is itself", () => {
    const a = base.with(isLeapYear);

    expect(a(a)).toBe(a);
    expect(a(base)).toBe(a);
    expect(base(base)).toBe(base);
    expect(base(a)("2024-05-15").isLeapYear()).toBe(true);
  });

  it("a factory called with an addon or another function parses it as invalid", () => {
    const a = base.with(isLeapYear);

    expect(a(<never>isDST).isValid()).toBe(false);
    expect(a(<never>(() => {})).isValid()).toBe(false);
    expect(a(<never>Object.assign(() => {}, { a: [] })).isValid()).toBe(false);
    expect(a(<never>base.with(isDST).bind(null)).isValid()).toBe(false);
    expect(a(<never>new Proxy(base.with(isDST), {})).isValid()).toBe(false);
  });

  it("a factory called with a value that can't be read is an invalid instance", () => {
    const revoked = Proxy.revocable({}, {});
    const trapped = new Proxy(
      {},
      {
        getPrototypeOf() {
          throw new Error("x");
        },
      }
    );

    revoked.revoke();
    for (const value of [
      revoked.proxy,
      trapped,
      {
        get a() {
          throw new Error("x");
        },
      },
    ]) {
      expect(() => base(<never>value)).not.toThrow();
      expect(base(<never>value).isValid()).toBe(false);
      expect(
        base
          .with(isLeapYear)(<never>value)
          .isValid()
      ).toBe(false);
    }
  });

  it("a factory called with an instance of a factory is an instance, with a factory it is a factory", () => {
    const a = base.with(isLeapYear);

    expect(a(a("2024-05-15")).isValid()).toBe(true);
    expect(base(a("2024-05-15")).isValid()).toBe(true);
    expect(base(a)).not.toBe(base);
  });
});

describe("combining factories and configs", () => {
  it("with(factory) keeps the config of an addon a has when b has it only as a dependency", () => {
    const a = base.with([optionAddon, { option: 1 }]);
    const b = base.with(dependent);

    expect(option(a.with(b))).toBe(1);
    expect(option(b.with(a))).toBe(1);
  });

  it("a factory called with a factory keeps the config of an addon it has when the other has it only as a dependency", () => {
    expect(option(base.with([optionAddon, { option: 1 }])(base.with(dependent)))).toBe(1);
  });

  it("with(factory) installs an addon b has as a dependency when a lacks it", () => {
    expect(option(base.with(base.with(dependent)))).toBeNull();
  });

  it("with(factory) takes a config b has over the config a has", () => {
    const a = base.with([optionAddon, { option: 1 }]);

    expect(option(a.with(base.with([optionAddon, { option: 2 }])))).toBe(2);
  });
});

describe("a value that can't be read", () => {
  it("is an invalid instance in every form of the factory", () => {
    const a = base.with(isLeapYear, customParseFormat);

    for (const value of unreadableValues() as never[]) {
      for (const result of [
        a(value),
        a(value, "YYYY"),
        a(value, "YYYY", "en", true),
        a(value, {}),
        a(value, { utc: true }),
        a(value, { zone: "UTC" }),
        a.utc(value),
        a.utc(value, "YYYY"),
        a.tz(value, "UTC"),
        a.tz(value, "YYYY", "UTC"),
      ]) {
        expect(result.isValid()).toBe(false);
      }
    }
  });

  it("is not an instance of a factory", () => {
    for (const value of unreadableValues() as never[]) expect(base.isYuga(value)).toBe(false);
  });

  it("is invalid for a factory with a parse hook, as for the core's", () => {
    const hooked = base.with(
      defineAddon((_, __, factory) => {
        const { parse } = factory.$;

        factory.$.parse = (config, zone) => parse.call(factory.$, config, zone);
      })
    );

    for (const value of unreadableValues() as never[]) {
      expect(hooked(value).isValid()).toBe(false);
      expect(hooked(value, {}).isValid()).toBe(false);
    }
  });
});

describe("a unit or amount that can't be read", () => {
  const a = base.with(inputs, duration);
  const date = () => a("2024-05-15T10:00:00Z");

  it("makes add, subtract and set invalid, never throws", () => {
    const { proxy, revoke } = Proxy.revocable({}, {});

    revoke();

    for (const value of [proxy, ...unreadableValues()] as never[]) {
      expect(date().add(1, value).isValid()).toBe(false);
      expect(date().subtract(1, value).isValid()).toBe(false);
      expect(() => date().add(value, value)).not.toThrow();
      expect(() => date().set(value, 1)).not.toThrow();
    }

    expect(date().add(proxy).isValid()).toBe(false);
    expect(date().subtract(proxy).isValid()).toBe(false);
    expect(date().set(proxy).isValid()).toBe(false);
    expect(date().set(proxy, 1).isValid()).toBe(false);
  });
});

describe("options of a factory call that can't be read", () => {
  it("are ignored, and options on a prototype are honoured", () => {
    for (const value of unreadableValues() as never[]) {
      expect(() => base("2024-05-15T10:00:00Z", value)).not.toThrow();
    }

    expect(base("2024-05-15T10:00:00Z", Object.create({ utc: true })).utcOffset()).toBe(0);
  });
});

const revokedOf = (target: object) => {
  const { proxy, revoke } = Proxy.revocable(target, {});

  revoke();

  return proxy;
};
const trap = () => {
  throw new Error("trap");
};

describe("lists, functions and options that throw on a read", () => {
  it("are ignored as the options and the template of a factory call", () => {
    for (const value of [
      revokedOf([]),
      revokedOf(() => {}),
      new Proxy([], { get: trap }),
      new Proxy(() => {}, { get: trap }),
    ] as never[]) {
      expect(() => base("2024-05-15T10:00:00Z", value)).not.toThrow();
      expect(() => base("2024-05-15T10:00:00Z", value, "en")).not.toThrow();
      expect(() => base.utc("2024-05-15T10:00:00Z", value)).not.toThrow();
    }
  });
});
