import * as everyAddon from "@/addons/index.js";
import { interval } from "@/addons/interval/index.js";
import { plain } from "@/addons/plain/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { weeks } from "@/addons/weeks/index.js";
import { conversions } from "@/addons/conversions/index.js";
import { bounds } from "@/addons/bounds/index.js";
import { diff } from "@/addons/diff/index.js";
import { format as formatAddon } from "@/addons/format/index.js";
import { locales } from "@/addons/locales/index.js";
import { customParseFormat } from "@/addons/custom-parse-format/index.js";
import { duration } from "@/addons/duration/index.js";
import { chronology as calendars } from "@/addons/chronology/index.js";
import { durationFormat } from "@/addons/duration-format/index.js";
import { isDST } from "@/addons/is-dst/index.js";
import { isLeapYear } from "@/addons/is-leap-year/index.js";
import { minMax } from "@/addons/min-max/index.js";
import { inputs } from "@/addons/inputs/index.js";
import { relativeTime } from "@/addons/relative-time/index.js";
// cspell:disable -- Month and weekday names in other languages.
import { type Addon, defineAddon, yuga as core, type yuga as yugaType } from "@/index.js";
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
import { utcOffsetOf, isNode } from "./helpers.js";
import { read as checked, valid } from "../shared/valid.js";

const base = valid(core);

const yuga = valid(base.with(customParseFormat, inputs, diff, locales, bounds, conversions, weeks));

// NOTE: `customParseFormat` is the Day.js plugin yuga's format parsing follows.
dayjs.extend(customParseFormatPlugin);
dayjs.extend(utc);
// NOTE: Loading a Moment.js locale makes it the global one.
moment.locale("en");

/**
 * What Node.js's `util.inspect` (and `console.log`) prints for a value with a custom inspect.
 */
const inspect = (value: yugaType.Yuga): string =>
  (<yugaType.Yuga & Record<symbol, () => string>>value)[
    Symbol.for("nodejs.util.inspect.custom")
  ]?.() ?? "";

/**
 * Compares the public API against Day.js (core, `customParseFormat`, `utc`), Moment.js and
 * Temporal. `TZ` is "America/New_York" (see `vitest.config.ts`), the nightly run sets others.
 */
interface ShiftsFactory {
  testShiftName(): string;
  testShiftDays(from: string, to: string): string;
  testRoster(): string;
}

declare module "yugajs" {
  export namespace yuga {
    export interface AddonKinds<Ids extends string> {
      testShifts: {
        Factory: { testShiftName(): string } & ("interval" extends Ids
          ? { testShiftDays(from: string, to: string): string }
          : {});
      };
    }
  }
}

// NOTE: Every built-in addon's export name, which is its `id`, is one of its type's ids and one a
// `when` takes. `pnpm typescript` checks it.
type Misnamed = {
  [Name in keyof typeof everyAddon]: Name extends NonNullable<
    (typeof everyAddon)[Name]["$ids"]
  >[number] &
    keyof yugaType.AddonKinds<string>
    ? never
    : Name;
}[keyof typeof everyAddon];
export const misnamed: [Misnamed] extends [never] ? true : Misnamed = true;

describe("Factory", () => {
  it("should read the quarter, not the week, on a factory with no addon", () => {
    const date = base("2024-05-15 10:20");

    expect(date.quarter).toBe(2);
    expect(Reflect.get(date, "week")).toBeUndefined();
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

      expect(instance.localeName).toBe(expected.locale());
      expect(instance.format("MMMM")).toBe(expected.locale(es).format("MMMM"));
      // NOTE: Day.js core ignores a string as the second argument, yuga reads it as a format.
      expect(dayjs("2024-05-15", "es" as never).locale()).toBe("en");
    });

    it("should read the locale option as a defined locale's name", () => {
      const pirate = {
        ...yuga.en,
        name: "pirate-option",
        months: yuga.en.months.map((m) => `${m}, arr`),
      };

      yuga.define({ locales: { "pirate-option": pirate } });

      expect(yuga("2024-05-15", { locale: "pirate-option" }).format("MMMM")).toBe("May, arr");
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
      expect(instance.hour).toBe(3);
      // NOTE: In the time zone asked for, not the parsed one's.
      expect(instance.$T?.timeZoneId).toBe("Europe/Berlin");
      expect(yuga(zoned, {}).$T?.equals(zoned)).toBe(true);
    });

    it("should treat null options as none", () => {
      expect(+yuga("2024-05-15", null as never)).toBe(+dayjs("2024-05-15"));
    });
  });

  describe("Statics", () => {
    it("should expose the locales the same as Day.js", () => {
      expect(yuga.Ls).toBe(yuga.locales);
      // NOTE: Day.js's types don't declare its `en` static.
      const dayjsEn = (<typeof dayjs & { en: (typeof dayjs.Ls)[string] }>dayjs).en;

      expect(dayjsEn).toBe(dayjs.Ls["en"]);
      expect(yuga.en.name).toBe(dayjsEn.name);
      expect(yuga.en.months).toEqual(dayjsEn.months);
      expect(yuga.locales["en"]).toBe(yuga.en);
    });

    it("should get the locale of the factory, and make a new factory for another, unlike Day.js's global", async () => {
      expect(yuga.locale()).toBe(dayjs.locale());

      const british = await yuga.locale("en-GB");

      expect(british).not.toBe(yuga);
      expect(british.locale()).toBe("en-gb");
      expect(british().localeName).toBe("en-gb");
      expect(yuga.locale()).toBe("en");
      expect(yuga().localeName).toBe("en");
      // NOTE: An unknown tag, or the locale it has already, is the same factory.
      expect(await british.locale("xx-unknown-tag-!")).toBe(british);
      expect(await british.locale("en-gb")).toBe(british);
      // NOTE: A chosen `"en"` is a factory of its own, a date given to it takes it.
      expect((await yuga.locale("en")).locale()).toBe("en");
      expect((await british.locale("fr")).locale()).toBe("fr");
      expect(british.locale()).toBe("en-gb");
    });

    it("should create unix timestamps in the locale of the factory", async () => {
      expect(checked((await yuga.locale("fr")).unix(1715767230)).localeName).toBe("fr");
      expect(yuga.unix(1715767230).localeName).toBe("en");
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

    it("should find the locale of instances and configs", async () => {
      const german = await yuga.locale("de");

      expect(german.$.localeOf(german().locale("fr"))).toBe(yuga.locales["fr"]);
      expect(german.$.localeOf(german())).toBe(yuga.locales["de"]);
      expect(german.$.localeOf({ locale: "ja" })).toBe(yuga.locales["ja"]);
      expect(german.$.localeOf({ parsable: german().locale("fr") })).toBe(yuga.locales["fr"]);
      expect(german.$.localeOf({})).toBe(yuga.locales["de"]);
      expect(yuga.$.localeOf({})).toBe(yuga.en);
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

  // NOTE: The warnings of augment: the development probe of an earlier test's locale may still be
  // running, its message is not augment's.
  const augmentWarnings = () =>
    warn.mock.calls
      .map(([message]) => String(message))
      .filter((message) => !message.includes("aren't loaded in this factory"));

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

  it("returns the same factory for addons it has installed already", () => {
    const withLeap = valid(base.with(isLeapYear));

    expect(withLeap.with(isLeapYear)).toBe(withLeap);
    expect(withLeap.with()).toBe(withLeap);
  });

  it.runIf(isNode)("combines with a factory that has augment", async () => {
    const { yuga: root, core: bare } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const { isDST: dst } = await import("@/addons/is-dst/index.js");

    expect(checked(bare.with(dst).with(root.with(leap))("2024-05-15")).isLeapYear()).toBe(true);
    expect(checked(bare.with(leap)(root)("2024-05-15")).isLeapYear()).toBe(true);
  });

  it.runIf(isNode)("changes every factory, the ones made before too", async () => {
    const { yuga: root, core: bare } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const { isDST: dst } = await import("@/addons/is-dst/index.js");
    const before = valid(root.with(leap));
    const after = valid(before.with(dst));
    let received: (yugaType.YugaClass<never> | yugaType.Factory<never>)[] = [];

    // NOTE: Called on a child factory, it still changes the root one.
    after.augment(
      {
        "fn-1": (Class, factory) => {
          received = received.length ? received : [Class, factory];
          Object.assign(Class.prototype, { answer: () => 42 });
          Object.assign(factory, { answered: () => 43 });
          // NOTE: A member the others have of their own (every factory has `with`) is theirs.
          Object.assign(factory, { isYuga: () => "root" });
        },
      },
      { quiet: true }
    );

    for (const factory of [root, before, after, root.with(dst), after.with(leap)]) {
      const date = factory("2024-05-15");
      const instance = <typeof date & { answer(): number }>date;

      expect(instance.answer()).toBe(42);
    }
    // NOTE: A member the root gets is reachable from every factory, before and after, and a
    // factory's own members win.
    for (const factory of [root, before, after, root.with(dst), after.with(leap)]) {
      expect((<typeof factory & { answered(): number }>factory).answered()).toBe(43);
    }
    expect((<typeof core & { isYuga(): string }>bare).isYuga()).toBe("root");
    expect(before.isYuga(before("2024-05-15"))).toBe(true);
    expect(after.isYuga(after("2024-05-15"))).toBe(true);
    expect(received[1]).toBe(bare);
    expect(received[0]).toBe(Object.getPrototypeOf(root.with(leap)("2024-05-15").constructor));
  });

  it.runIf(isNode)("replaces a method of core, and runs every function in order", async () => {
    const { yuga: root } = await freshAugment();
    const calls: number[] = [];
    const child = valid(root.with());

    root.augment(
      {
        "fn-2": () => calls.push(1),
        "fn-3": (Class) => {
          calls.push(2);

          // NOTE: A class without its own inherits core's.
          const own = Object.getOwnPropertyDescriptor(Class.prototype, "daysInMonth");

          if (!own) return;

          Object.defineProperty(Class.prototype, "daysInMonth", {
            configurable: true,
            get(this: object) {
              return <number>own.get!.call(this) + 1000;
            },
          });
        },
        "fn-4": () => calls.push(3),
      },
      { quiet: true }
    );
    expect([...new Set(calls)]).toEqual([1, 2, 3]);
    expect(checked(root("2024-05-15T10:00:00Z", { utc: true })).daysInMonth).toBe(1031);
    expect(checked(child("2024-05-15T10:00:00Z", { utc: true })).daysInMonth).toBe(1031);
  });

  it.runIf(isNode)(
    "reaches the methods addons wrap, in factories made before and after",
    async () => {
      const { yuga: root } = await freshAugment();
      const { periods } = await import("@/addons/periods/index.js");
      const { chronology } = await import("@/addons/chronology/index.js");
      const { duration: durations } = await import("@/addons/duration/index.js");
      const before = valid(root.with(periods, chronology, durations));

      root.augment(
        {
          "fn-5": (Class) => {
            for (const name of ["add", "subtract", "toString"])
              Object.assign(Class.prototype, { [name]: () => `core ${name}` });

            Object.defineProperty(Class.prototype, "daysInMonth", {
              configurable: true,
              get: () => "core daysInMonth",
            });
          },
        },
        { quiet: true }
      );

      const after = valid(root.with(durations, periods).with(chronology));

      for (const factory of [before, after]) {
        const date = checked(factory("2024-05-15"));

        expect(date.add(1, "day")).toBe("core add");
        expect(checked(date.add(factory.duration(1, "day")))).toBe("core add");
        expect(date.subtract(1, "day")).toBe("core subtract");
        expect(date.daysInMonth).toBe("core daysInMonth");
        expect(date.toString()).toBe("core toString");
      }
    }
  );

  it.runIf(isNode)("reaches the methods custom chronologies wrap", async () => {
    const { yuga: root } = await freshAugment();
    const { customChronology } = await import("@/addons/custom-chronology/index.js");
    const before = valid(root.with(customChronology));

    root.augment(
      {
        "fn-6": (Class) => {
          Object.defineProperty(Class.prototype, "daysInMonth", {
            configurable: true,
            get: () => "core daysInMonth",
          });
        },
      },
      { quiet: true }
    );

    const after = valid(root.with(customChronology));

    for (const factory of [before, after]) {
      expect(checked(factory("2024-05-15")).daysInMonth).toBe("core daysInMonth");
    }
  });

  it.runIf(isNode)("warns once per key in development, and not for quiet", async () => {
    const { yuga: root } = await freshAugment();

    root.augment({ silent: () => {} }, { quiet: true });
    expect(augmentWarnings()).toEqual([]);
    root.augment({ first: () => {} });
    root.augment({ second: () => {} });
    root.with().augment({ second: () => {} });
    const messages = warn.mock.calls.map(([message]) => String(message));

    // NOTE: The factories made before `augment` was installed add one warning, once.
    expect(messages.filter((message) => message.includes("escape hatch"))).toHaveLength(2);
    expect(messages.some((message) => message.includes('"first"'))).toBe(true);
    expect(messages.some((message) => message.includes("`with`"))).toBe(true);
  });

  it.runIf(isNode)("says nothing in production, or without a process", async () => {
    const { yuga: root } = await freshAugment();

    vi.stubEnv("NODE_ENV", "production");
    root.augment({ "fn-11": () => {} });
    vi.unstubAllEnvs();
    vi.stubGlobal("process", undefined);
    expect(() => root.augment({ "fn-12": () => {} })).not.toThrow();
    expect(augmentWarnings()).toEqual([]);
  });

  it.runIf(isNode)("does nothing for an addon, or for what isn't a function", async () => {
    const { yuga: root, defineAddon: define } = await freshAugment();
    const { isLeapYear: leap } = await import("@/addons/is-leap-year/index.js");
    const ran: yugaType.Context<undefined>[] = [];
    const own = define<undefined>({
      id: "own",
      install(context) {
        ran.push(context);
      },
    });

    // @ts-expect-error An addon is not a function of `augment`.
    root.augment({ "fn-13": leap }, { quiet: true });
    // @ts-expect-error The same for one made here.
    root.augment({ "fn-14": own }, { quiet: true });
    root.augment({ "fn-15": <never>null, "fn-16": <never>1 }, { quiet: true });
    expect(ran).toEqual([]);
    expect("isLeapYear" in root("2024-05-15")).toBe(false);
    expect(augmentWarnings()).toEqual([]);
    expect(checked(root.with(leap)("2024-05-15")).isLeapYear()).toBe(true);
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
    const child = valid(base.with(isLeapYear));

    expect(child).not.toBe(base);
    expect(child("2024-05-15").isLeapYear()).toBe(true);
    expect("isLeapYear" in base("2024-05-15")).toBe(false);
  });

  it("chains, and takes several addons at once", () => {
    const chained = valid(base.with(isLeapYear).with(isDST));
    const together = valid(base.with(isLeapYear, isDST));

    for (const factory of [chained, together]) {
      expect(factory("2024-05-15").isLeapYear()).toBe(true);
      expect(factory("2024-05-15").isDST).toBeTypeOf("function");
    }
    // NOTE: `with(a, b)` is `with(a).with(b)`, which is cached.
    expect(together).toBe(chained);
  });

  it("returns the same factory for the same bare addon, whatever the way it is called", () => {
    expect(base.with(isLeapYear)).toBe(base.with(isLeapYear));
    expect(base.with(isLeapYear, isDST)).toBe(base.with(isLeapYear).with(isDST));
    expect(base.with(isLeapYear, isDST)).toBe(base.with(isLeapYear, isDST));
    // NOTE: The cache is of the receiver: another receiver makes its own.
    expect(base.with(isDST).with(isLeapYear)).not.toBe(base.with(isLeapYear).with(isDST));
    expect(base.with(isLeapYear)).not.toBe(base.with(isDST));
  });

  it("makes a factory for a tuple with a config each time, and for a factory", () => {
    const first = valid(base.with([relativeTime, { rounding: Math.floor }]));
    const second = valid(base.with([relativeTime, { rounding: Math.floor }]));
    const child = valid(base.with(isLeapYear));

    expect(first).not.toBe(second);
    expect(base.with(child)).not.toBe(child);
    expect(base.with(child)("2024-05-15").isLeapYear()).toBe(true);
  });

  it("doesn't cache an addon that throws, it throws again", () => {
    let calls = 0;
    const thrower = defineAddon<undefined>({
      id: "thrower",
      install() {
        calls++;

        throw new Error("broken");
      },
    });

    expect(() => valid(base.with(thrower))).toThrow("broken");
    expect(() => valid(base.with(thrower))).toThrow("broken");
    expect(calls).toBe(2);
  });

  it("returns the receiver for nothing to install", () => {
    const child = valid(base.with(isLeapYear));

    expect(base.with()).toBe(base);
    expect(child.with(isLeapYear)).toBe(child);
  });

  it("returns the receiver for the same addon with the same config object", () => {
    const options = { rounding: Math.floor };
    const child = valid(base.with([relativeTime, options]));

    expect(child.with([relativeTime, options])).toBe(child);
    expect(child.with([relativeTime, { ...options }])).not.toBe(child);
  });

  it("takes a config only as a tuple, tuples and bare addons mix", () => {
    const seen: ({ option: number } | undefined)[] = [];
    const first = defineAddon<{ option: number }>({
      id: "first",
      install({ config }) {
        seen.push(config);
      },
    });
    const second = defineAddon<undefined>({
      id: "second",
      install({ config }) {
        seen.push(config);
      },
    });
    const options = { option: 1 };

    expect(base.with(second, [first, options], isLeapYear)).not.toBe(base);
    expect(seen).toEqual([undefined, options]);
  });

  it("gives a new config to the child only", () => {
    const parent = valid(base.with([relativeTime, { rounding: Math.floor }]));
    const child = valid(parent.with([relativeTime, { rounding: Math.ceil }]));

    expect(parent("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("an hour ago");
    expect(child("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("2 hours ago");
    expect(parent("2024-05-15T10:00:00Z").from("2024-05-15T11:40:00Z")).toBe("an hour ago");
  });

  it("installs the dependencies first with their default config, and keeps one that is installed", () => {
    const configs: ({ option: number } | "dependent" | undefined)[] = [];
    const dependency = defineAddon<{ option: number } | undefined>({
      id: "dependency",
      install({ config }) {
        configs.push(config);
      },
    });
    const dependent = defineAddon<undefined>({
      id: "dependent",
      requires: [dependency],
      install() {
        configs.push("dependent");
      },
    });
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
    const seen: ({ option: number } | undefined)[] = [];
    const cfgAddon = defineAddon<{ option: number } | undefined>({
      id: "cfgAddon",
      install({ config }) {
        seen.push(config);
      },
    });
    const dependent = defineAddon<undefined>({
      id: "dependent",
      requires: [cfgAddon],
      install() {},
    });
    const c = { option: 1 };
    const d = { option: 2 };
    const last = () => seen.at(-1);
    type Installed = ReturnType<typeof base>["constructor"] & {
      a: readonly (readonly [typeof cfgAddon, { option: number } | undefined])[];
    };
    const configOf = (factory: typeof base) =>
      (<Installed>factory("2024-01-01").constructor).a.find(([addon]) => addon === cfgAddon)?.[1];

    const tables: (typeof dependent | typeof cfgAddon | [typeof cfgAddon, typeof c])[][] = [
      [dependent, [cfgAddon, c]],
      [[cfgAddon, c], dependent],
      [cfgAddon, [cfgAddon, c]],
      [[cfgAddon, c], cfgAddon],
      [[cfgAddon, c], dependent, cfgAddon],
    ];

    for (const entries of tables) {
      seen.length = 0;
      base.with(...entries);
      expect(last()).toBe(c);
      expect(seen.every((config) => config === c)).toBe(true);
    }

    // NOTE: Two explicit configs of one addon in a call, the last wins.
    seen.length = 0;
    base.with([cfgAddon, c], dependent, [cfgAddon, d]);
    expect(last()).toBe(d);

    // NOTE: Across calls, a dependency already installed keeps its config, an explicit one replaces.
    const parent = valid(base.with([cfgAddon, c]));

    expect(configOf(parent.with(dependent))).toBe(c);
    expect(configOf(parent.with([cfgAddon, d]))).toBe(d);
    expect(configOf(parent.with(dependent, [cfgAddon, d]))).toBe(d);
  });

  it("wraps once whatever the chain, and leaves the receiver alone", () => {
    const calls: string[] = [];
    const counting = defineAddon<undefined>({
      id: "counting",
      install({ Class }) {
        const { add } = Class.prototype;

        Class.prototype.add = <typeof add>(
          function (this: yugaType.Yuga, ...args: Parameters<typeof add>) {
            calls.push("add");

            return add.apply(this, args);
          }
        );
      },
    });
    const once = valid(base.with(counting, inputs, duration));
    const chained = valid(
      base.with(counting).with(isLeapYear).with(inputs).with(duration).with(isDST)
    );
    const run = (factory: typeof once) => {
      calls.length = 0;
      const set = factory("2024-05-15").set({ year: 2025 }).toISOString();
      const added = checked(factory("2024-05-15").add(factory.duration({ days: 1 }))).toISOString();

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

  it("skips an addon met twice in a dependency cycle", () => {
    const itself: Addon<undefined> = defineAddon<undefined>({
      id: "itself",
      install() {},
    });
    const loop: Addon<undefined>[] = [];
    const first = defineAddon<undefined>({
      id: "first",
      requires: loop,
      install() {},
    });
    const second = defineAddon<undefined>({
      id: "second",
      requires: [first],
      install() {},
    });

    Object.assign(itself, { dependencies: [itself] });
    loop.push(second);

    expect(base.with(itself)).not.toBe(base);
    expect(base.with(first)).not.toBe(base);
    expect(base.with(first)("2024-05-15").isValid()).toBe(true);
    expect(base.with(isLeapYear).with(isDST)("2024-05-15").isLeapYear()).toBe(true);
  });

  it("lets the throw of an addon that throws when installed reach the caller, and leaves the factory as it was", () => {
    const error = new Error("broken");
    const thrower = defineAddon<undefined>({
      id: "thrower",
      install() {
        throw error;
      },
    });

    expect(() => valid(base.with(thrower))).toThrow(error);
    expect("leak" in base("2024-05-15")).toBe(false);
  });

  it("has no format or locale in core, and ignores the locale option without locales", () => {
    expect(typeof (<yugaType.Yuga<"format">>base()).format).toBe("undefined");
    expect(typeof (<yugaType.Yuga<"locales">>base()).locale).toBe("undefined");
    expect(typeof (<yugaType.Factory<"locales">>(<object>base)).locale).toBe("undefined");
    // @ts-expect-error core has no locale option
    expect(base("2024-05-15", { locale: "fr" }).valueOf()).toBe(base("2024-05-15").valueOf());
  });

  it("makes the instances of a factory method belong to its factory", () => {
    const first = valid(base.with(minMax));
    const second = valid(base.with(isDST, minMax));
    const early = first("2024-01-01");
    const late = second("2024-06-01");

    for (const result of [first.min(early, late), first.max(early, late)]) {
      expect(result!.constructor).toBe(early.constructor);
    }
    expect(first.max(early, late)!.toISOString()).toBe(late.toISOString());
    expect(first.max(early, late)).not.toBe(late);
    expect(first.min(early, late)).toBe(early);
  });

  it("copies the settings of the receiver, then they are independent", async () => {
    const root = valid(base.with(formatAddon, locales));
    const parent = (await root.with(isLeapYear).locale("fr")).tz.default("Asia/Tokyo");
    const child = valid(parent.with(isDST));

    expect(child.locale()).toBe("fr");
    expect(checked(child("2024-05-15T00:00:00Z")).timeZoneId).toBe("Asia/Tokyo");

    const other = (await child.locale("de")).tz.default("America/New_York");
    const spanish = await parent.locale("es");

    expect(parent.locale()).toBe("fr");
    expect(child.locale()).toBe("fr");
    expect(other.locale()).toBe("de");
    expect(spanish.locale()).toBe("es");
    expect(checked(other("2024-05-15")).localeName).toBe("de");
    expect(checked(spanish("2024-05-15")).localeName).toBe("es");
    expect(checked(parent("2024-05-15T00:00:00Z")).timeZoneId).toBe("Asia/Tokyo");
    expect(checked(spanish("2024-05-15T00:00:00Z")).timeZoneId).toBe("Asia/Tokyo");
    expect(checked(other("2024-05-15T00:00:00Z")).timeZoneId).toBe("America/New_York");
    // NOTE: Not the root's.
    expect(root.locale()).toBe("en");
    expect(root.tz.default()).toBeNull();
  });

  it("shares the registered locales, and keeps the current locale per factory", async () => {
    const root = valid(base.with(formatAddon, locales));
    const first = valid(root.with(isLeapYear));
    const second = valid(root.with(isDST));

    first.define({
      locales: {
        "with-test": {
          months: first.en.months,
          weekdays: first.en.weekdays,
          ordinal: first.en.ordinal,
        },
      },
    });

    expect((await second.locale("with-test")).locale()).toBe("with-test");
    expect(second.locales["with-test"]).toBe(first.locales["with-test"]);
    expect(first.locale()).toBe("en");

    const named = await first.locale("with-test");

    expect(named.locale()).toBe("with-test");
    expect(first.locale()).toBe("en");
    expect(second.locale()).toBe("en");
    expect(checked(named("2024-05-15")).localeName).toBe("with-test");
    expect(first("2024-05-15").localeName).toBe("en");
    expect(second("2024-05-15").localeName).toBe("en");
  });

  it("compares across factories, and every instance is a yuga", () => {
    const first = valid(base.with(isLeapYear, diff, bounds));
    const second = valid(base.with(isDST, bounds));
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
    const first = valid(base.with(isLeapYear, diff));
    const second = valid(base.with(isDST));
    const a = first("2024-05-15T10:00:00Z");
    const moved = second(a);

    expect(a.add(1, "day").constructor).toBe(a.constructor);
    expect(a.diff(second("2024-05-14T10:00:00Z"))).toBeGreaterThan(0);
    expect(moved.constructor).toBe(second("2024-05-15").constructor);
    expect(moved.constructor).not.toBe(a.constructor);
    expect(moved.toISOString()).toBe(a.toISOString());
  });

  it("makes the instances of a factory a plain subclass of core's: 2 levels of prototypes, own statics", () => {
    const child = valid(base.with(isLeapYear));
    const instance = child("2024-05-15");
    const Core = <typeof Object>Object.getPrototypeOf(instance.constructor);
    const proto = Object.getPrototypeOf(instance);

    expect(instance instanceof Core).toBe(true);
    expect(Object.getPrototypeOf(proto)).toBe(Core.prototype);
    expect(Object.getPrototypeOf(Core.prototype)).toBe(Object.prototype);
    expect(Object.hasOwn(proto, "constructor")).toBe(true);
    expect(Object.keys(instance)).toEqual(Object.keys(base("2024-05-15")));
    const later = instance.add(1, "day").add(1, "month");
    expect([later.month, later.day]).toEqual([6, 16]);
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
    expect(
      +yuga("2024-05-15T10:20:30+02:00", {
        format: yuga.$.format,
        zone: "Asia/Tokyo",
      })
    ).toBe(Date.UTC(2024, 4, 15, 8, 20, 30));
  });

  it("should read month names case-insensitively, short or long (the same as Moment.js)", () => {
    for (const value of ["15 may 2024", "15 MAY 2024", "15 Sep 2024", "15 september 2024"]) {
      expect(+yuga(value, "D MMM YYYY")).toBe(+moment(value, "D MMM YYYY"));
      expect(+yuga(value, "D MMMM YYYY")).toBe(+moment(value, "D MMMM YYYY"));
    }
  });

  it("should read month names of the locale the same as Moment.js", async () => {
    for (const value of ["15 mai 2024", "1 févr. 2024", "31 décembre 1999", "3 août 2024"]) {
      for (const format of ["D MMMM YYYY", "D MMM YYYY"]) {
        const instance = yuga(value, format, "fr");

        expect(+instance).toBe(+moment(value, format, "fr"));
        expect(instance.localeName).toBe("fr");
      }
    }
    expect(+(await yuga.locale("fr"))("15 mai 2024", "D MMMM YYYY")).toBe(
      +moment("15 mai 2024", "D MMMM YYYY", "fr")
    );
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
    expect(yuga("0050-03-01", "YYYY-MM-DD").year).toBe(50);
    expect(+yuga("0050-03-01Z", "YYYY-MM-DDZ")).toBe(+moment.utc("0050-03-01", "YYYY-MM-DD"));
  });
});

describe("Locale on instances", () => {
  it("should default to the locale of the factory at creation, the same as Day.js's global", async () => {
    const before = yuga("2024-05-15");
    const fr = await yuga.locale("fr");

    expect(before.localeName).toBe("en");
    expect(yuga("2024-05-15").localeName).toBe("en");
    expect(checked(fr("2024-05-15")).localeName).toBe("fr");
    expect(
      (<yugaType.Yuga<"locales">>(<yugaType.YugaClass>fr().constructor).create(0, undefined))
        .localeName
    ).toBe("fr");
    expect(checked(fr("2024-05-15")).format("dddd")).toBe("mercredi");
  });

  it("should carry the locale through every derived instance", () => {
    const instance = yuga("2024-05-15 10:20").locale("fr");
    const derived = [
      instance.clone(),
      instance.set("month", 1),
      instance.set("year", 2020),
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

    for (const result of derived) expect(result.localeName).toBe("fr");
    expect(yuga(instance, { locale: "de" }).localeName).toBe("de");
  });

  it("should not change the instance nor the global locale", () => {
    const instance = yuga("2024-05-15");
    const french = instance.locale("fr");

    expect(instance.localeName).toBe("en");
    expect(french.localeName).toBe("fr");
    expect(yuga.locale()).toBe("en");
    expect(+french).toBe(+instance);
  });

  it("should use a defined locale on the instance", () => {
    yuga.define({
      locales: { "custom-weeks": { ...yuga.en, name: "custom-weeks", weekStart: 3 } },
    });

    expect(yuga("2024-05-13").locale("custom-weeks").startOf("week").day).toBe(8);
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
    expect(yuga("2024-05-19").locale("ar").weekOfYear).toBe(moment("2024-05-19").isoWeek());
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
      const floor = zoned.round({
        smallestUnit: "hour",
        roundingMode: "floor",
      }).epochMilliseconds;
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
      expect(instance.timeZoneId).toBe(zone);
      expect(instance.hour).toBe(expected.hour);
      expect(utcOffsetOf(instance)).toBe(Math.round(expected.offsetNanoseconds / 9e11) * 15);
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
      expect(instance.$T?.equals(yuga(value).toTemporal().withTimeZone(zone))).toBe(true);
    }
  });

  it.each(zones)("should convert to %s the same as Temporal", (zone) => {
    for (const iso of [
      "2024-05-15T10:20:30.040Z",
      "2024-03-31T01:00:00Z",
      "2024-11-03T06:30:00Z",
    ]) {
      const instance = checked(yuga(iso).tz(zone));
      const expected = Temporal.Instant.from(iso).toZonedDateTimeISO(zone);

      expect(+instance).toBe(expected.epochMilliseconds);
      expect([
        instance.year,
        instance.month - 1,
        instance.day,
        instance.hour,
        instance.minute,
      ]).toEqual([expected.year, expected.month - 1, expected.day, expected.hour, expected.minute]);
      expect(instance.toTemporal().equals(expected)).toBe(true);
    }
  });

  it.each(zones)("should keep the local time converting to %s", (zone) => {
    const instance = checked(yuga("2024-05-15 10:20").tz(zone, true));
    const expected = Temporal.PlainDateTime.from("2024-05-15T10:20").toZonedDateTime(zone);

    expect(+instance).toBe(expected.epochMilliseconds);
    expect(instance.hour).toBe(10);
  });

  it("should get the time zone of the instance", () => {
    expect(yuga().timeZoneId).toBe(Temporal.Now.timeZoneId());
    expect(yuga().utc().timeZoneId).toBe("UTC");
    expect(yuga.tz(0, "asia/tokyo").timeZoneId).toBe("Asia/Tokyo");
    expect(yuga.tz(0, "+05:30").offset).toBe("+05:30");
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
    expect(instance.hour).toBe(inUtc.hour);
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
    expect(utcOffsetOf(yuga(null).tz("Asia/Tokyo"))).toBeNaN();
  });

  it("should read offsets in a time zone", () => {
    const berlin = yuga.tz("2024-05-15 10:20", "Europe/Berlin");

    expect(berlin.offset).toBe("+02:00");
    expect(berlin.format("Z ZZ")).toBe("+02:00 +0200");
  });
});

describe("Temporal conversions", () => {
  const zoned = Temporal.ZonedDateTime.from("2024-05-15T10:20:30.040+09:00[Asia/Tokyo]");

  it("should convert to a zoned date time", () => {
    expect(yuga(zoned).toTemporal().equals(zoned)).toBe(true);
    // NOTE: The system's time zone (`TZ`, `YUGA_TZ` in the nightly run).
    expect(yuga("2024-05-15 10:20").toTemporal().toString()).toBe(
      Temporal.PlainDateTime.from("2024-05-15T10:20")
        .toZonedDateTime(Temporal.Now.timeZoneId())
        .toString()
    );
    expect(yuga("2024-05-15 10:20", { utc: true }).toTemporal().timeZoneId).toBe("UTC");
  });

  it("should be null when invalid", () => {
    expect(yuga(null).toTemporal()).toBeNull();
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
      '{"at":"2024-05-15T00:00:00+00:00[UTC]"}'
    );
    expect(base("garbage").toJSON()).toBeNull();
    expect(JSON.stringify(base("garbage"))).toBe("null");
  });

  it("should write toString as Temporal does", () => {
    expect(String(base.tz("2026-12-21 10:00", "Asia/Jerusalem"))).toBe(
      "2026-12-21T10:00:00+02:00[Asia/Jerusalem]"
    );
    expect(`${base.tz("2024-05-15 12:00:00.5", "America/New_York")}`).toBe(
      "2024-05-15T12:00:00.5-04:00[America/New_York]"
    );
    expect(base.tz(Date.UTC(-1, 0, 1), "UTC").toString()).toBe("-000001-01-01T00:00:00+00:00[UTC]");
    expect(base("garbage").toString()).toBe("Invalid Date");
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
    expect(Object.keys(yuga())).toEqual(["$e", "$n", "$z", "$l", "$k", "$h", "$c"]);
  });
});

describe("Frozen and compared instances", () => {
  it("should read a frozen instance", () => {
    const frozen = () => Object.freeze(yuga.utc("2024-03-01T10:20:00Z"));

    expect(frozen().year).toBe(2024);
    expect(frozen().dayOfWeek).toBe(5);
    expect(frozen().diff("2024-01-01T00:00:00Z", "month")).toBe(2);
    expect(frozen().startOf("month").toISOString()).toBe("2024-03-01T00:00:00.000Z");
    expect(frozen().clone().month).toBe(3);
    expect(Object.freeze(yuga("2024-03-01")).day).toBe(1);
  });

  it("should read through a frozen factory", () => {
    const factory = Object.freeze(base.with(diff));

    expect(factory("2024-03-01").year).toBe(2024);
  });

  it("should read an instance of another copy, one without this copy's caches", () => {
    const older = <ReturnType<typeof yuga>>Object.assign(
      Object.create(Object.getPrototypeOf(yuga(0))),
      {
        $e: 0,
        $z: "UTC",
        $l: "en",
        $k: "iso8601",
      }
    );

    expect(yuga(older).year).toBe(1970);
    expect(checked(older).month).toBe(1);
    expect(checked(older).clone().day).toBe(1);
  });

  it("should read through a deep proxy without writing to it", () => {
    const written = vi.fn<() => boolean>(() => true);
    const proxyOf = <T extends object>(target: T): T =>
      new Proxy(target, {
        get(of, key, receiver) {
          const value = <object | number | string | undefined>Reflect.get(of, key, receiver);

          return typeof value === "object" ? proxyOf(value) : value;
        },
        set: written,
        defineProperty: written,
      });
    const proxy = proxyOf(yuga.utc("2024-03-01T10:20:00Z"));

    expect(proxy.year).toBe(2024);
    expect(proxy.startOf("month").toISOString()).toBe("2024-03-01T00:00:00.000Z");
    expect(proxy.diff("2024-01-01T00:00:00Z", "month")).toBe(2);
    expect(written).not.toHaveBeenCalled();
  });

  it("should keep equal instances equal whichever was read", () => {
    const read = yuga("2024-03-01");
    const unread = yuga("2024-03-01");

    expect(read.year).toBe(2024);
    expect(read).toStrictEqual(unread);
    expect(read.clone()).toStrictEqual(unread);
    expect(read).not.toStrictEqual(yuga("2024-03-02"));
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
type Probe = {
  (parsable?: yugaType.Parsable): { option(): number | null; mark?(): string };
};
// NOTE: What a config does, through the factory: `from` rounds as the config says.
const from = (factory: yugaType.Factory<"relativeTime">) =>
  checked(factory("2024-05-15T10:00:00Z")).from("2024-05-15T11:40:00Z");
const optionAddon = defineAddon<{ option: number } | undefined>({
  id: "optionAddon",
  install({ config, Class }) {
    Object.assign(Class.prototype, { option: () => config?.option ?? null });
  },
});
const dependent = defineAddon<undefined>({
  id: "dependent",
  requires: [optionAddon],
  install() {},
});
const option = (factory: typeof base) => (<Probe & typeof factory>factory)("2024-05-15").option();
const markOf = (factory: typeof base) => (<Probe & typeof factory>factory)("2024-05-15").mark?.();
const marking = (mark: string) =>
  defineAddon<undefined>({
    id: "marking",
    install({ Class }) {
      Object.assign(Class.prototype, { mark: () => mark });
    },
  });

describe("combining factories", () => {
  it("with(factory) has the addons of both, as the two built in a row", () => {
    const a = valid(base.with(isLeapYear));
    const b = valid(base.with(isDST));
    const both = valid(a.with(b));

    expect(both("2024-05-15").isLeapYear()).toBe(true);
    expect(checked(both("2024-05-15", { utc: true })).isDST()).toBe(false);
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
    const a = valid(base.with([relativeTime, floor]));
    const b = valid(base.with([relativeTime, ceil]));

    expect(from(a.with(b))).toBe("2 hours ago");
    expect(from(b.with(a))).toBe("an hour ago");
  });

  it("with(factory) lets the later addon replace the method of the earlier one", () => {
    const a = valid(base.with(marking("a")));
    const b = valid(base.with(marking("b")));

    expect(markOf(a.with(b))).toBe("b");
    expect(markOf(b.with(a))).toBe("a");
  });

  it("with(factory) mixes with addons and tuples in one call", () => {
    const both = valid(base.with(isLeapYear).with(base.with(isDST), minMax, [relativeTime, ceil]));

    expect(both("2024-05-15").isLeapYear()).toBe(true);
    expect(checked(both("2024-05-15", { utc: true })).isDST()).toBe(false);
    expect(both.min).toBeTypeOf("function");
    expect(from(both)).toBe("2 hours ago");
  });

  it("with(factory) of a factory that has nothing new returns the factory itself", () => {
    const a = valid(base.with(isLeapYear, isDST));

    expect(a.with(a)).toBe(a);
    expect(a.with(base.with(isDST))).toBe(a);
    expect(a.with(base)).toBe(a);
    expect(base.with(base)).toBe(base);
  });

  it("with(factory) of a factory with addons gives them to a factory with none", () => {
    expect(base.with(base.with(isLeapYear))("2024-05-15").isLeapYear()).toBe(true);
  });

  it("with(factory) leaves both factories as they are", () => {
    const a = valid(base.with(isLeapYear));
    const b = valid(base.with(isDST));

    a.with(b);
    expect(a("2024-05-15")).not.toHaveProperty("isDST");
    expect(b("2024-05-15")).not.toHaveProperty("isLeapYear");
  });

  it("with(factory) takes a factory made from a factory made from a factory", () => {
    const deep = valid(base.with(isLeapYear).with(isDST).with(minMax));
    const day = checked(base.with(deep)("2024-05-15", { utc: true }));

    expect(day.isLeapYear()).toBe(true);
    expect(day.isDST()).toBe(false);
    expect(base.with(deep).min).toBeTypeOf("function");
  });

  it("a factory called with a factory is the same as with(factory)", () => {
    const a = valid(base.with(isLeapYear));
    const b = valid(base.with([relativeTime, floor]));

    expect(from(a(b))).toBe("an hour ago");
    expect(checked(a(b)("2024-05-15")).isLeapYear()).toBe(true);
    expect(from(base.with([relativeTime, floor])(base.with([relativeTime, ceil])))).toBe(
      "2 hours ago"
    );
  });

  it("a factory called with itself, the root or one with nothing new is itself", () => {
    const a = valid(base.with(isLeapYear));

    expect(a(a)).toBe(a);
    expect(a(base)).toBe(a);
    expect(base(base)).toBe(base);
    expect(checked(base(a)("2024-05-15")).isLeapYear()).toBe(true);
  });

  it("a factory called with an addon or another function parses it as invalid", () => {
    const a = valid(base.with(isLeapYear));

    expect(a(<never>isDST).isValid()).toBe(false);
    expect(a(<never>(() => {})).isValid()).toBe(false);
    expect(a(<never>Object.assign(() => {}, { a: [] })).isValid()).toBe(false);
    expect(a(<never>base.with(isDST).bind(null)).isValid()).toBe(false);
    expect(a(<never>new Proxy(base.with(isDST), {})).isValid()).toBe(false);
  });

  it("a factory called with an instance of a factory is an instance, with a factory it is a factory", () => {
    const a = valid(base.with(isLeapYear));

    expect(a(a("2024-05-15")).isValid()).toBe(true);
    expect(base(a("2024-05-15")).isValid()).toBe(true);
    expect(base(a)).not.toBe(base);
  });
});

describe("combining factories and configs", () => {
  it("with(factory) keeps the config of an addon a has when b has it only as a dependency", () => {
    const a = valid(base.with([optionAddon, { option: 1 }]));
    const b = valid(base.with(dependent));

    expect(option(a.with(b))).toBe(1);
    expect(option(b.with(a))).toBe(1);
  });

  it("a factory called with a factory keeps the config of an addon it has when the other has it only as a dependency", () => {
    expect(option(valid(core.with([optionAddon, { option: 1 }])(core.with(dependent))))).toBe(1);
  });

  it("with(factory) installs an addon b has as a dependency when a lacks it", () => {
    expect(option(base.with(base.with(dependent)))).toBeNull();
  });

  it("with(factory) takes a config b has over the config a has", () => {
    const a = valid(base.with([optionAddon, { option: 1 }]));

    expect(option(a.with(base.with([optionAddon, { option: 2 }])))).toBe(2);
  });
});

describe("options of a factory call", () => {
  it("honours options on a prototype", () => {
    expect(checked(base("2024-05-15T10:00:00Z", Object.create({ utc: true }))).offset).toBe(
      "+00:00"
    );
  });
});

describe("Mistakes a factory reports", () => {
  it("should warn when define gets a key whose addon the factory lacks", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    // NOTE: No locale in it: registering one, even an empty part of `en`, outlives the test.
    const definitions = <yugaType.Definitions>{ locales: {} };

    expect(base.define(definitions)).toBeNull();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('define() ignored "locales"'));

    warn.mockClear();
    base.with(locales).define(definitions);
    expect(warn).not.toHaveBeenCalled();

    warn.mockRestore();
  });

  // NOTE: A browser build has `NODE_ENV` replaced, only Node.js reads it at run time.
  it.runIf(isNode)("should not warn or explain in production", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    vi.stubEnv("NODE_ENV", "production");
    base.define({ locales: {} });
    expect(warn).not.toHaveBeenCalled();
    expect(() => valid(base.with(formatAddon, <never>{}))).toThrow(TypeError);

    vi.unstubAllEnvs();
    warn.mockRestore();
  });

  it("should say how an addon takes its config", () => {
    for (const entries of [[formatAddon, {}], [{}], [[{}, 1]], [undefined, formatAddon]])
      // @ts-expect-error entries the types refuse
      expect(() => valid(core.with(...entries))).toThrow("with([addon, config])");
  });
});

describe("Invalid dates", () => {
  const value = checked;
  const invalid: [string, () => yugaType.Yuga | yugaType.Yuga.Invalid, yugaType.Yuga.Reason][] = [
    ["text that isn't a date", () => base("nope"), "unreadable"],
    ["a day the month doesn't have", () => base("2024-02-30"), "unreadable"],
    ["null", () => base(null), "unreadable"],
    ["NaN", () => base(Number.NaN), "out-of-range"],
    ["an invalid Date", () => base(new Date(Number.NaN)), "out-of-range"],
    ["a number past the range", () => base(8.64e15 + 1), "out-of-range"],
    ["an infinite number", () => base.utc(Infinity), "out-of-range"],
    ["Unix seconds past the range", () => base.unix(1e13), "out-of-range"],
    ["Unix seconds that are no number", () => base.unix(Number.NaN), "out-of-range"],
    ["text past the range", () => base("+300000-01-01"), "unreadable"],
    ["text in UTC past the range", () => base("+275760-09-14T00:00:00Z"), "unreadable"],
    ["adding past the range", () => base(8.64e15).add(1, "day"), "out-of-range"],
    ["subtracting past the range", () => base(0).subtract(1e9, "year"), "out-of-range"],
    ["adding milliseconds past the range", () => base(8.64e15).add(1), "out-of-range"],
    ["adding nanoseconds past the range", () => base(8.64e15).add(1, "ns"), "out-of-range"],
    ["adding NaN", () => checked(base(0).add(Number.NaN, "day")), "out-of-range"],
    ["adding an unknown unit", () => base(0).add(1, <never>"fortnights"), "out-of-range"],
    ["an unknown time zone", () => base(0).tz("Mars/Olympus"), "unknown-zone"],
    ["a zone option", () => base("2024-05-15", { zone: "Mars/Olympus" }), "unknown-zone"],
    ["yuga.tz", () => base.tz("2024-05-15", "Mars/Olympus"), "unknown-zone"],
    ["another calendar", () => base("2024-05-15[u-ca=hebrew]"), "unreadable"],
  ];

  it.each(invalid)("should say why: %s", (_, make, reason) => {
    const date = value(make());

    expect(date.isValid()).toBe(false);
    expect((<yugaType.Yuga.Invalid>(<object>date)).reason).toBe(reason);
  });

  it.each(invalid)("should keep the reason through the methods: %s", (_, make, reason) => {
    const date = value(make());
    const results = [
      date.clone(),
      date.add(1, "day"),
      date.subtract(1, "ns"),
      date.tz("Asia/Tokyo"),
      date.tz("Mars/Olympus"),
      date.utc(),
      date.local(true),
      base(date),
      base.utc(date),
      base.with(locales)(date).locale("fr"),
    ];

    for (const result of results) {
      expect((<yugaType.Yuga.Invalid>(<object>result)).reason).toBe(reason);
    }
  });

  it("should have no reason on a valid date", () => {
    expect((<{ reason: string | null }>(<object>base(0))).reason).toBeNull();
  });

  it("should give the date or the fallback", () => {
    const date = base(0);
    const fallback = base(1);
    const invalidDate = value(base("nope"));

    expect(date.or(fallback)).toBe(date);
    expect(date.or(null)).toBe(date);
    expect(invalidDate.or(fallback)).toBe(fallback);
    expect(invalidDate.or(null)).toBeNull();
  });
});

describe("The start and end of an invalid date", () => {
  const bounded = valid(core.with(bounds));

  it.each(["year", "day", "ms", "us", "ns"] as const)("should keep the reason: %s", (unit) => {
    const date = bounded("nope");
    const results = [date.startOf(unit), date.endOf(unit)];

    expect(results.map((result) => (<yugaType.Yuga.Invalid>(<object>result)).reason)).toEqual([
      "unreadable",
      "unreadable",
    ]);
  });
});

// oxlint-disable typescript/no-restricted-types, vitest/valid-expect, vitest/no-conditional-expect, unicorn/consistent-function-scoping -- values are what the methods
// give, of any type, and an assertion names the method it is for.
// NOTE: Every kind of value an addon creates has the same contract (#733). The kinds are found in the
// source, so a new one fails here until it has its examples.
type Value = {
  isValid(): boolean;
  or(fallback: never): unknown;
  readonly reason?: string | null;
};
const isValue = (value: unknown): value is Value =>
  typeof (<Value | null>value)?.isValid === "function";
const methodsOf = (value: object) => {
  const names = new Set<string>();

  for (let at = value; at !== Object.prototype; at = <object>Object.getPrototypeOf(at)) {
    for (const [name, { value: member, get }] of Object.entries(
      Object.getOwnPropertyDescriptors(at)
    )) {
      // NOTE: A plain value's methods of other addons are getters, there when a date has them.
      const method = member ?? get?.call(value);

      if (typeof method === "function" && name !== "constructor") names.add(name);
    }
  }

  return [...names];
};

describe("values that may be invalid", () => {
  const built = core.with(
    ...(<(typeof duration | typeof interval | typeof plain | typeof recurrence)[]>(
      (<object>Object.values(everyAddon))
    ))
  ) as yugaType.Factory<"duration" | "interval" | "plain" | "recurrence">;
  const nan: number = Number.NaN;
  const date = () => built("2024-03-01T00:00:00Z").or(null)!;
  const badZone = () => date().tz("No/Zone" as string);
  const notANumber = () => built(nan);
  const badCalendar = () => built("2024-03-01T00:00:00Z[UTC][u-ca=nope]");
  type Kind<Reason extends string> = {
    valid: () => unknown;
    invalid: Record<Reason, () => unknown>;
  };
  const rejected = (text: string) =>
    built(text, <never>{ zone: "America/New_York", disambiguation: "reject" });
  const dates: Record<yugaType.Yuga.Reason, () => unknown> = {
    unreadable: () => built("nope"),
    "unknown-zone": badZone,
    "unknown-calendar": badCalendar,
    "out-of-range": notANumber,
    "skipped-time": () => rejected("2026-03-08 02:30"),
    "repeated-time": () => rejected("2026-11-01 01:30"),
  };
  const between = (start: unknown, end: unknown) => built.interval(<never>start, <never>end);
  const kinds: {
    Yuga: Kind<yugaType.Yuga.Reason>;
    Duration: Kind<yugaType.Duration.Reason>;
    Interval: Kind<yugaType.Interval.Reason>;
    Recurrence: Kind<yugaType.Recurrence.Reason>;
    PlainDate: Kind<yugaType.PlainDate.Reason>;
    PlainDateTime: Kind<yugaType.PlainDateTime.Reason>;
    PlainInterval: Kind<yugaType.PlainDate.Reason | "end-before-start">;
  } = {
    Yuga: { valid: date, invalid: dates },
    Duration: {
      valid: () => built.duration({ days: 1 }),
      invalid: {
        unreadable: () => built.duration("nope"),
        "out-of-range": () => built.duration(<number>1e300, "year"),
      },
    },
    Interval: {
      valid: () => between(date(), date().add(1, "day")),
      invalid: {
        unreadable: () => built.interval("nope"),
        "unknown-zone": () => between(badZone(), date()),
        "unknown-calendar": () => between(badCalendar(), date()),
        "out-of-range": () => between(notANumber(), date()),
        "end-before-start": () => between(date().add(1, "day"), date()),
        "skipped-time": () => between(dates["skipped-time"](), date()),
        "repeated-time": () => between(dates["repeated-time"](), date()),
      },
    },
    Recurrence: {
      valid: () => built.recurrence("FREQ=DAILY", date()),
      invalid: {
        unreadable: () => built.recurrence("nope"),
        "unknown-zone": () =>
          built.recurrence("DTSTART;TZID=No/Zone:20240101T000000\nRRULE:FREQ=DAILY"),
        "unknown-calendar": () => built.recurrence("FREQ=DAILY", <never>badCalendar()),
        "out-of-range": () => built.recurrence("FREQ=DAILY", <never>notANumber()),
        "end-before-start": () =>
          built.recurrence(
            { frequency: "daily", exclude: ["2024-03-05/2024-03-01"] },
            <never>date()
          ),
        "skipped-time": () => built.recurrence("FREQ=DAILY", <never>dates["skipped-time"]()),
        "repeated-time": () => built.recurrence("FREQ=DAILY", <never>dates["repeated-time"]()),
      },
    },
    PlainDate: {
      valid: () => built.plainDate("2024-03-01"),
      invalid: {
        unreadable: () => built.plainDate("nope"),
        "unknown-calendar": () => built.plainDate("2024-03-01[u-ca=nope]"),
        "out-of-range": () => built.plainDate({ year: nan, month: 1, day: 1 }),
      },
    },
    PlainDateTime: {
      valid: () => built.plainDateTime("2024-03-01"),
      invalid: {
        unreadable: () => built.plainDateTime("nope"),
        "unknown-calendar": () => built.plainDateTime("2024-03-01[u-ca=nope]"),
        "out-of-range": () => built.plainDateTime({ year: nan, month: 1, day: 1 }),
      },
    },
    PlainInterval: {
      valid: () => built.plainDate.interval("2024-03-01/2024-03-05"),
      invalid: {
        unreadable: () => built.plainDate.interval("nope"),
        "unknown-calendar": () => built.plainDate.interval("2024-03-01[u-ca=nope]", "2024-03-05"),
        "out-of-range": () =>
          built.plainDate.interval({ year: nan, month: 1, day: 1 }, "2024-03-05"),
        "end-before-start": () => built.plainDate.interval("2024-03-05", "2024-03-01"),
      },
    },
  };
  // NOTE: Vite reads the call, and the types declared here know no options.
  // NOTE: Arguments for the methods that need them, or that move a value with them: a method
  // without a sample here fails the test.
  const day = () => date().add(1, "day");
  const span = () => between(date(), day());
  const rule = () => built.recurrence("FREQ=DAILY;COUNT=2", date());
  const onDate = () => [date()];
  const onSpan = () => [span()];
  const byUnit = () => ["day"];
  const moved = () => [1, "day"];
  const flag = () => [true];
  // NOTE: `Kind.method` where one kind's method takes something else.
  const samples: Record<string, () => unknown[]> = {
    abuts: onSpan,
    add: moved,
    all: () => [1],
    as: byUnit,
    between: () => [date(), day()],
    businessAdd: () => [1],
    businessDiff: onDate,
    businessSubtract: () => [1],
    calendar: onDate,
    cancel: onDate,
    ceil: byUnit,
    chronology: () => ["hebrew"],
    conflicts: () => [rule()],
    contains: onDate,
    count: byUnit,
    diff: onDate,
    divideEqually: () => [2],
    duration: () => [{ hours: 1 }],
    endOf: byUnit,
    engulfs: onSpan,
    equals: onDate,
    floor: byUnit,
    format: () => ["D"],
    formatRange: () => ["D"],
    from: onDate,
    fromNow: flag,
    get: byUnit,
    humanize: flag,
    intersection: onSpan,
    intervals: () => [date(), day()],
    isAfter: onDate,
    isBefore: onDate,
    isBetween: () => [date(), day()],
    isSame: onDate,
    "Interval.isSame": onSpan,
    "PlainInterval.withStart": () => ["2024-03-02"],
    "PlainInterval.withEnd": () => ["2024-03-02"],
    isSameOrAfter: onDate,
    isSameOrBefore: onDate,
    in: () => ["UTC"],
    iterate: moved,
    "Recurrence.iterate": onDate,
    local: flag,
    locale: () => ["fr"],
    move: () => [date(), day()],
    next: onDate,
    observe: () => [{}],
    offsetName: () => ["long"],
    overlaps: onSpan,
    preciseDiff: onDate,
    previous: onDate,
    round: byUnit,
    set: () => ["day", 1],
    since: onDate,
    splitBy: moved,
    startOf: byUnit,
    subscribe: () => [() => {}],
    subtract: moved,
    to: onDate,
    toISOString: () => [],
    toPlainDate: () => [],
    toPlainDateTime: () => [{ hour: 1 }],
    toLocaleString: () => [],
    toNow: flag,
    tz: () => ["UTC"],
    union: onSpan,
    until: onDate,
    utc: flag,
    utcOffset: () => [60],
    with: () => [{ count: 1 }],
    withEnd: () => [day()],
    withStart: onDate,
  };

  const sources = <Record<string, string>>(<object>import.meta.glob(
    ["../../src/*.ts", "../../src/{addons,shared}/**/*.ts"],
    // @ts-expect-error -- the options are Vite's.
    { query: "?raw", import: "default", eager: true }
  ));
  const classes = Object.values(sources).flatMap((source) =>
    source
      .split(/^(?= *(?:export )?class \w)/m)
      .filter((part) => /^ *(?:export )?class /.test(part) && /^ +isValid\(\)/m.test(part))
  );
  it("should have examples for every class with isValid, each checked by TypeScript", () => {
    const names = classes.map((part) => /class (\w+)/.exec(part)![1]!);
    // NOTE: One class in the source, one of its own for each of the two kinds at run time.
    const made = names.flatMap((name) =>
      name === "PlainValue" ? ["PlainDate", "PlainDateTime"] : [name]
    );

    expect(made.toSorted()).toEqual(Object.keys(kinds).toSorted());
    for (const name of names) {
      expect(Object.values(sources).join("")).toMatch(new RegExp(`ContractOr<\\s*${name},`));
    }
  });

  for (const [name, { valid: make, invalid }] of Object.entries(kinds)) {
    it(`should give a valid ${name} no reason and itself from or()`, () => {
      const value = <Value>make();

      expect(value.isValid()).toBe(true);
      expect(value.reason).toBeNull();
      expect(value.or(<never>null)).toBe(value);
    });

    it(`should keep the reason of an invalid ${name} through its methods`, () => {
      for (const [reason, broken] of Object.entries(<Record<string, () => unknown>>invalid)) {
        const value = <Value>broken();
        const fallback = make();

        expect(value.isValid()).toBe(false);
        expect(value.reason).toBe(reason);
        expect(value.or(<never>fallback)).toBe(fallback);

        const methods = methodsOf(value).filter((method) => !method.startsWith("$"));
        const needsArguments = (method: string) =>
          (<Record<string, () => void>>(<object>value))[method]!.length > 0;
        // NOTE: A `Map`, so `toString` and the like aren't found on a prototype.
        const table = new Map(Object.entries(samples));
        const sampleOf = (method: string) => table.get(`${name}.${method}`) ?? table.get(method);
        const missing = methods.filter(
          (method) => method !== "or" && needsArguments(method) && !sampleOf(method)
        );

        expect(missing, "methods with no sample arguments").toEqual([]);

        // NOTE: Every method, with its samples when it has them. `or` gives the fallback, above.
        const calls = methods
          .filter((method) => method !== "or")
          .flatMap((method) =>
            (<unknown[][]>(needsArguments(method) ? [] : [[method]])).concat(
              sampleOf(method) ? [[method, ...sampleOf(method)!()]] : []
            )
          );

        // NOTE: A method that takes a unit, with one shorter than a day and one longer.
        for (const method of methods) {
          if (["ceil", "floor", "round", "startOf", "endOf"].includes(method))
            calls.push([method, "hour"], [method, "month"]);
          if (["add", "subtract"].includes(method))
            calls.push([method, 1, "hour"], [method, 1, "month"]);
        }

        for (const [called, ...args] of calls) {
          const method = <string>called;
          let result: unknown;

          expect(
            () => {
              result = (<Record<string, (...all: unknown[]) => unknown>>(<object>value))[method]!(
                ...args
              );
            },
            `${method}(${String(args)})`
          ).not.toThrow();

          for (const given of Array.isArray(result) ? <unknown[]>result : [result]) {
            if (!isValue(given)) continue;
            // NOTE: These replace an end, which may be the bad one.
            if (given.isValid() && ["withStart", "withEnd"].includes(method)) continue;

            expect(given.isValid(), `${method}(${String(args)})`).toBe(false);
            // NOTE: Another kind may not have the reason (a duration has no zone).
            const own = Object.keys(kinds[<keyof typeof kinds>given.constructor.name].invalid);
            const kept = own.includes(reason);

            expect(own, `${method}(${String(args)})`).toContain(given.reason);
            if (kept) expect(given.reason, `${method}(${String(args)})`).toBe(reason);
          }
        }
      }
    });
  }
});
// oxlint-enable typescript/no-restricted-types, vitest/valid-expect, vitest/no-conditional-expect, unicorn/consistent-function-scoping

describe("equals", () => {
  const instant = 1_718_000_000_123_456_789n;
  const zones = [
    "UTC",
    "Etc/UTC",
    "GMT",
    "+05:30",
    "+0530",
    "Asia/Kolkata",
    "Asia/Calcutta",
    "asia/kolkata",
    "America/New_York",
    "US/Eastern",
    "Europe/Kyiv",
    "Europe/Kiev",
    "Atlantic/Reykjavik",
    "Africa/Abidjan",
  ];
  const factory = core.with(conversions);
  const date = (value: yugaType.Parsable) => checked(factory(value));

  it("should agree with Temporal on every pair of zones", () => {
    for (const a of zones)
      for (const b of zones) {
        const one = new Temporal.ZonedDateTime(instant, a);
        const other = new Temporal.ZonedDateTime(instant, b);

        expect(date(one).equals(date(other)), `${a} ${b}`).toBe(one.equals(other));
      }
  });

  it("should compare the moment to the nanosecond", () => {
    const one = date(new Temporal.ZonedDateTime(instant, "UTC"));

    expect(one.equals(factory(new Temporal.ZonedDateTime(instant, "UTC")))).toBe(true);
    expect(one.equals(one.add(1, "ns"))).toBe(false);
    expect(one.equals(one.add(1, "ms"))).toBe(false);
  });

  it("should read its argument the same as the factory", () => {
    const one = date("2024-05-15T10:00:00.000Z");

    expect(one.equals("2024-05-15T10:00:00Z")).toBe(true);
    expect(one.equals(one.valueOf())).toBe(true);
    expect(one.equals(new Date(one.valueOf()))).toBe(true);
    // NOTE: A string is read in the factory's zone, not in the date's.
    expect(one.tz("Asia/Tokyo").equals("2024-05-15T10:00:00Z")).toBe(
      one.timeZoneId === "Asia/Tokyo"
    );
    expect(
      date(Temporal.ZonedDateTime.from("2024-05-15T10:00[Asia/Tokyo]")).equals(
        Temporal.ZonedDateTime.from("2024-05-15T10:00[Asia/Tokyo]")
      )
    ).toBe(true);
  });

  it("should compare the calendar of a Temporal.ZonedDateTime in equals", () => {
    const calendared = valid(core.with(calendars));
    const start = calendared("2024-05-15T10:00:00.000000001");
    const hebrew = checked(start.chronology("hebrew"));

    for (const calendar of <const>["iso8601", "hebrew", "gregory", "japanese", "islamic-civil"]) {
      const other = checked(start.chronology(calendar));
      const zoned = other.toTemporal();

      expect(other.equals(zoned)).toBe(true);
      expect(start.equals(zoned)).toBe(calendar === "iso8601");
      expect(other.equals(zoned.withCalendar("buddhist"))).toBe(false);
      expect(other.equals(zoned.add({ nanoseconds: 1 }))).toBe(false);
      expect(other.equals(zoned.withTimeZone("Pacific/Marquesas"))).toBe(false);
    }

    expect(valid(core)(start.valueOf()).equals(hebrew.toTemporal())).toBe(false);
    expect(checked(core(NaN)).equals(start.toTemporal())).toBe(false);

    const zulu = valid(calendared)("2024-05-15T10:00:00+00:00[UTC]");

    expect(zulu.equals(zulu.toTemporal().withTimeZone("+00:00"))).toBe(true);
  });

  it("should not count the locale, and count the calendar", () => {
    const english = core.with(locales, calendars, conversions);
    const one = checked(english(new Temporal.ZonedDateTime(instant, "UTC")));

    expect(one.equals(one.locale("fr"))).toBe(true);
    expect(one.equals(one.chronology("hebrew"))).toBe(false);
    expect(one.chronology("hebrew").equals(one.chronology("hebrew"))).toBe(true);
    expect(checked(core(one.valueOf())).equals(one.chronology("hebrew"))).toBe(false);
  });

  it("should be false for an invalid date, itself included", () => {
    const invalid = <yugaType.Yuga<"conversions">>(<object>factory("no date"));

    expect(invalid.equals(invalid)).toBe(false);
    expect(invalid.equals("no date")).toBe(false);
    expect(factory().equals(invalid)).toBe(false);
    expect(invalid.equals(factory())).toBe(false);
  });
});

const days = (factory: object): string | undefined =>
  (<Partial<ShiftsFactory>>factory).testShiftDays?.("2024-01-01", "2024-01-05");

const read = (factory: object): string | undefined => (<{ testRead?: string }>factory).testRead;

describe("defineAddon", () => {
  const ran: string[] = [];
  const shifts = defineAddon<string | undefined, "testShifts" | "diff">({
    id: "testShifts",
    requires: [diff],
    install({ config, yuga: factory }) {
      factory.testShiftName = () => config ?? "day";
    },
    when: {
      interval({ config, yuga: factory }) {
        ran.push("interval");
        factory.testShiftDays = (start, end) =>
          `${config ?? "day"} ${factory.interval(start, end).or(null)?.count("day")}`;
      },
    },
  });
  const roster = defineAddon({
    id: "testRoster",
    install() {},
    when: {
      testShifts({ yuga: factory }) {
        ran.push("testShifts");
        (<ShiftsFactory>(<object>factory)).testRoster = () => factory.testShiftName();
      },
    },
  });
  beforeEach(() => {
    ran.length = 0;
  });

  it.each([
    ["the partner first", () => core.with(interval, shifts)],
    ["the partner last", () => core.with(shifts, interval)],
    ["chained", () => core.with(shifts).with(interval)],
    ["chained the other way", () => core.with(interval).with(shifts)],
    ["a factory as an entry", () => core.with(core.with(shifts), interval)],
    ["a locale", () => core.with(shifts, interval).locale("en-gb")],
    ["a time zone", () => core.with(shifts, interval).tz.default("Asia/Tokyo")],
  ])("should run a part of when with both addons: %s", (_, make) => {
    expect(days(make())).toBe("day 4");
  });

  it("should give a part of when the addon's own config", () => {
    expect(days(core.with([shifts, "night"]).with(interval))).toBe("night 4");
    expect(days(core.with(interval, [shifts, "late"]))).toBe("late 4");
  });

  it("should run a part once for each factory that has both", () => {
    // NOTE: A tuple makes one factory in one step, bare addons make one for each, cached or not by
    // the tests run before.
    const factory = core.with([shifts, "once"], interval);

    expect(ran).toEqual(["interval"]);
    expect(factory.with([shifts, "once"])).toBe(factory);
    factory("2024-01-01");
    expect(ran).toEqual(["interval"]);
    factory.tz.default("Asia/Tokyo");
    expect(ran).toEqual(["interval", "interval"]);
  });

  it("should not run a part without the other addon", () => {
    expect(days(core.with(shifts))).toBeUndefined();
    expect("testRoster" in core.with(roster)).toBe(false);
    expect(ran).toEqual([]);
  });

  it("should pair two addons of a developer in either order", () => {
    for (const factory of [
      core.with([shifts, "a"], roster),
      core.with(roster, [shifts, "a"]),
      core.with(roster).with([shifts, "a"]),
    ])
      expect((<ShiftsFactory>(<object>factory)).testRoster()).toBe("a");
  });

  it("should install what an addon requires first, whatever the order given", () => {
    for (const factory of [
      core.with(shifts, diff),
      core.with(diff, shifts),
      core.with(shifts).with(diff),
    ])
      expect(checked(factory("2024-01-05")).diff("2024-01-01", "day")).toBe(4);
  });

  // NOTE: Reads what `plain`'s part for `interval` adds.
  const reader = defineAddon<undefined, "testReader" | "interval">({
    id: "testReader",
    requires: [interval],
    install() {},
    when: {
      plain({ yuga: factory }) {
        Object.assign(factory, { testRead: typeof factory.plainDate.interval });
      },
    },
  });
  it.each([
    ["the partner last", () => core.with(reader, plain)],
    ["the partner first", () => core.with(plain, reader)],
    ["the partner between", () => core.with(interval, plain, reader)],
    ["chained", () => core.with(reader).with(plain)],
    ["a factory first", () => core.with(core.with(reader), plain)],
  ])("should run a part after what a required addon's part added: %s", (_, make) => {
    expect(read(make())).toBe("function");
  });

  const later = defineAddon({
    id: "testLater",
    install({ yuga: factory }) {
      Object.assign(factory, {
        testRead: typeof (<yugaType.Factory<"plain" | "interval">>(<object>factory)).plainDate
          ?.interval,
      });
    },
  });

  it.each([
    ["in one call", () => core.with(interval, plain, later)],
    ["plain first", () => core.with(plain, interval, later)],
    ["a factory first", () => core.with(core.with(interval, plain), later)],
    ["chained", () => core.with(interval).with(plain).with(later)],
  ])("should run a pair's parts before a later addon's install: %s", (_, make) => {
    expect(read(make())).toBe("function");
  });

  it("should leave the factory it was made from without the parts", () => {
    const one = core.with(reader);
    const other = core.with(plain);

    one.with(plain);
    other.with(reader);
    expect(read(one)).toBeUndefined();
    expect(read(other)).toBeUndefined();
    expect("interval" in other.plainDate).toBe(false);
  });

  it("should never run a part under the addon's own id", () => {
    const own = defineAddon({
      id: "testShifts",
      install() {},
      when: {
        testShifts() {
          ran.push("own");
        },
      },
    });

    core.with(own);
    expect(ran).toEqual([]);
  });

  it("should not take the old form", () => {
    const old = <never>(() => {});

    expect(() => defineAddon(old)).toThrow("one object with `id` and `install`");
    expect(() => core.with(old)).toThrow("one object with `id` and `install`");
  });

  it("should warn in development about two addons with one id", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const first = defineAddon({ id: "testTwin", install() {} });
    const second = defineAddon({ id: "testTwin", install() {} });

    core.with(first).with(first);
    expect(warn).not.toHaveBeenCalled();
    core.with(first, second);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('the id "testTwin"'));
    warn.mockRestore();
  });

  it("should give every built-in addon an id of its own, its export's name", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const addons = Object.entries(everyAddon);

    for (const [name, addon] of addons) expect(addon.id).toBe(name);

    core.with(...addons.map(([, addon]) => <Addon<undefined>>addon));
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
