import { beforeEach, describe, expect, it, vi } from "vitest";
import { isNode } from "./helpers.js";
import type { yuga as yugaType } from "@/index.js";
import { read as checked, valid } from "../shared/valid.js";

type Method = (
  this: yugaType.Yuga,
  ...args: Parameters<yugaType.Yuga["add"]> | []
) => number | string | yugaType.Yuga;

type Proto = Record<string, Method>;

const protoOf = (Class: { prototype: yugaType.Yuga }): Proto =>
  <yugaType.Yuga & Proto>Class.prototype;

/**
 * A fresh library with the addons the tests use: augmenters stay for the life of the module, so
 * each test has its own.
 */
const load = async () => {
  vi.resetModules();

  const { yuga } = await import("@/index.js");
  const { augment } = await import("@/addons/augment/index.js");
  const { chronology } = await import("@/addons/chronology/index.js");
  const { duration } = await import("@/addons/duration/index.js");
  const { format } = await import("@/addons/format/index.js");
  const { setters } = await import("@/addons/setters/index.js");
  const { zoneNames } = await import("@/addons/zone-names/index.js");
  const { defineAddon } = await import("@/index.js");

  return { yuga, augment, chronology, defineAddon, duration, format, setters, zoneNames };
};

const classOf = (instance: object): { prototype: yugaType.Yuga } =>
  <{ prototype: yugaType.Yuga }>Object.getPrototypeOf(instance).constructor;

const noop = () => {};

// NOTE: `daysInMonth` is a getter, one a class doesn't have is its parent's.
const addToDaysInMonth = (yugaClass: yugaType.YugaClass, added: number, read?: () => void) => {
  let at: object = yugaClass.prototype;

  while (!Object.getOwnPropertyDescriptor(at, "daysInMonth")) at = Object.getPrototypeOf(at);

  const { get } = <PropertyDescriptor>Object.getOwnPropertyDescriptor(at, "daysInMonth");

  Object.defineProperty(yugaClass.prototype, "daysInMonth", {
    configurable: true,
    get(this: yugaType.Yuga) {
      read?.();

      return <number>get!.call(this) + added;
    },
  });
};

describe("Augment addon", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("should not exist on a factory without the addon", async () => {
    const { yuga } = await load();

    expect("augment" in yuga).toBe(false);
  });

  it("should change core's class for every factory, the ones made before the call too", async () => {
    const { yuga, augment, setters } = await load();
    const factory = valid(yuga.with(augment));
    const early = valid(factory.with(setters));
    const calls: yugaType.Factory[] = [];

    factory.augment(
      {
        "fn-1": (Class, root) => {
          calls.push(root);
          protoOf(Class)["augmentedAnswer"] = () => 42;
        },
      },
      { quiet: true }
    );

    expect(
      protoOf(classOf(early("2024-05-15")))["augmentedAnswer"]!.call(early("2024-05-15"))
    ).toBe(42);
    expect(
      protoOf(classOf(yuga("2024-05-15")))["augmentedAnswer"]!.call(checked(yuga("2024-05-15")))
    ).toBe(42);
    expect(calls[0]).toBe(yuga);
    // NOTE: Core's once, a factory's own copy of a new name is dropped (core has it).
    expect(Object.hasOwn(<object>classOf(early("2024-05-15")).prototype, "augmentedAnswer")).toBe(
      false
    );
  });

  it("should reach a method an addon installed, once, on factories made before and after", async () => {
    const { yuga, augment, chronology } = await load();
    const factory = valid(yuga.with(augment));
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = valid(factory.with(chronology));
    const base = early("2024-05-15").daysInMonth;

    factory.augment(
      {
        "fn-2": (Class) => addToDaysInMonth(Class, 100),
      },
      { quiet: true }
    );

    const later = valid(yuga.with(chronology));
    const chained = valid(early.with(chronology));

    expect(checked(yuga("2024-05-15")).daysInMonth).toBe(base + 100);
    expect(early("2024-05-15").daysInMonth).toBe(base + 100);
    expect(later("2024-05-15").daysInMonth).toBe(base + 100);
    expect(chained("2024-05-15").daysInMonth).toBe(base + 100);
    expect(factory("2024-05-15").daysInMonth).toBe(base + 100);
  });

  it("should pass a call through the wrapper once, whatever the addons that wrap the method", async () => {
    const { yuga, augment, chronology, duration, setters } = await load();
    const factory = valid(yuga.with(augment));
    const early = valid(factory.with(duration));
    const counts: Record<string, number> = {};

    factory.augment(
      {
        "fn-3": (Class) => {
          const original = protoOf(Class)["add"];

          if (original)
            protoOf(Class)["add"] = function (this: yugaType.Yuga, ...args: Parameters<Method>) {
              counts["add"] = (counts["add"] ?? 0) + 1;

              return original.apply(this, args);
            };

          addToDaysInMonth(Class, 0, () => {
            counts["daysInMonth"] = (counts["daysInMonth"] ?? 0) + 1;
          });
        },
      },
      { quiet: true }
    );

    const calls = (run: () => void, name: string) => {
      counts[name] = 0;
      run();

      return counts[name];
    };
    const chained = valid(factory.with(duration).with(setters));
    const both = valid(early.with(chronology));

    expect(calls(() => checked(yuga("2024-05-15")).add(1, "day"), "add")).toBe(1);
    expect(calls(() => early("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => chained("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => both("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => both("2024-05-15").daysInMonth, "daysInMonth")).toBe(1);
  });

  it("should apply to a factory made from a factory", async () => {
    const { yuga, augment, chronology, duration } = await load();
    const factory = valid(yuga.with(augment));
    const child = valid(factory.with(chronology));
    const grandChild = valid(child.with(duration));
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const base = grandChild("2024-05-15").daysInMonth;

    factory.augment(
      {
        "fn-4": (Class) => addToDaysInMonth(Class, 1),
      },
      { quiet: true }
    );

    expect(grandChild("2024-05-15").daysInMonth).toBe(base + 1);
    expect(grandChild.with(chronology)("2024-05-15").daysInMonth).toBe(base + 1);
  });

  it("should end when a function makes factories", async () => {
    const { yuga, augment, setters, chronology } = await load();
    const factory = valid(yuga.with(augment));
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = valid(factory.with(chronology));
    const base = early("2024-05-15").daysInMonth;
    let runs = 0;
    let counted = 0;

    // NOTE: A function that makes no factory runs once for each factory made so far (a browser
    // keeps the ones of earlier tests and files), the bound is on the runs made here, past that count.
    factory.augment({ "fn-5-count": () => counted++ }, { quiet: true });

    const known = counted;

    factory.augment(
      {
        "fn-5": (_, root) => {
          runs++;
          root.with(setters);
        },
      },
      { quiet: true }
    );

    expect(runs).toBeGreaterThan(0);
    expect(runs - known).toBeLessThan(20);
    expect(early("2024-05-15").daysInMonth).toBe(base);
  });

  it("should not keep a function that throws, and run a later one under its key", async () => {
    const { yuga, augment, defineAddon } = await load();
    const factory = valid(yuga.with(augment));
    // NOTE: An addon of its own, `with` caches the factory of one used before (a browser keeps them).
    const fresh = () =>
      defineAddon<undefined, "fresh">({
        id: "fresh",
        install() {},
      });
    let runs = 0;
    const broken = () => {
      runs++;
      throw new Error("boom");
    };

    expect(() => factory.augment({ "fn-throws": broken }, { quiet: true })).toThrow("boom");
    expect(factory.with(fresh())("2024-05-15").year).toBe(2024);
    expect(runs).toBe(1);

    // NOTE: The same function runs again, and a corrected one under the key.
    expect(() => factory.augment({ "fn-throws": broken }, { quiet: true })).toThrow("boom");

    let fixed = 0;

    factory.augment({ "fn-throws": () => fixed++ }, { quiet: true });
    factory.with(fresh());

    expect(runs).toBe(2);
    expect(fixed).toBeGreaterThan(1);
  });

  it("should throw once from with() for a function that fails on a later factory", async () => {
    const { yuga, augment, defineAddon } = await load();
    const factory = valid(yuga.with(augment));
    // NOTE: An addon of its own, `with` caches the factory of one used before (a browser keeps them).
    const fresh = () =>
      defineAddon<undefined, "fresh">({
        id: "fresh",
        install() {},
      });
    let broken = false;
    let runs = 0;

    factory.augment(
      {
        "fn-throws-later": () => {
          runs++;
          if (broken) throw new Error("later");
        },
      },
      { quiet: true }
    );
    broken = true;

    expect(() => valid(factory.with(fresh()))).toThrow("later");

    const reached = runs;

    expect(factory.with(fresh())("2024-05-15").isValid()).toBe(true);
    expect(runs).toBe(reached);
  });

  it("should give the real class", async () => {
    const { yuga, augment, chronology } = await load();
    const factory = valid(yuga.with(augment));
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = valid(factory.with(chronology));
    const base = early("2024-05-15").daysInMonth;
    const results: boolean[] = [];

    factory.augment(
      {
        "fn-6": (Class) => {
          type Constructor = new (epoch: number, zone?: string) => { valueOf(): number };
          const Real = <Constructor>Class;
          const made = new Real(0);
          const Sub = class extends Real {};

          results.push(made instanceof Real, new Sub(1) instanceof Real, made.valueOf() === 0);
        },
      },
      { quiet: true }
    );

    expect(results.length).toBeGreaterThan(3);
    expect(results.every(Boolean)).toBe(true);
    expect(early("2024-05-15").daysInMonth).toBe(base);
  });

  it("should not wrap twice a method a factory's class inherits from core", async () => {
    const { yuga, augment, setters } = await load();
    const factory = valid(yuga.with(augment));
    const early = valid(factory.with(setters));
    let calls = 0;

    factory.augment(
      {
        "fn-7": (Class) => {
          const original = protoOf(Class)["toISOString"]!;

          protoOf(Class)["toISOString"] = function (this: yugaType.Yuga) {
            calls++;

            return original.call(this);
          };
        },
      },
      { quiet: true }
    );

    early("2024-05-15").toISOString();
    expect(calls).toBe(1);
  });

  it("should remove an addon's method with delete, falling back to core's or none", async () => {
    const { yuga, augment, format, zoneNames } = await load();
    const factory = valid(yuga.with(augment));
    const withFormat = valid(factory.with(format));
    const withNames = valid(factory.with(zoneNames));

    factory.augment(
      {
        "fn-8": (Class) => {
          delete protoOf(Class)["format"];
          delete protoOf(Class)["toString"];
        },
      },
      { quiet: true }
    );

    const later = valid(yuga.with(format));

    expect(() => (<yugaType.Yuga<"format">>withFormat("2024-05-15")).format()).toThrow(TypeError);
    expect(() => (<yugaType.Yuga<"format">>later("2024-05-15")).format()).toThrow(TypeError);
    expect(withNames("2024-05-15T10:00:00Z").toString()).toBe(
      yuga("2024-05-15T10:00:00Z").toString()
    );
  });

  it("should run the functions in the key order of the object", async () => {
    const { yuga, augment } = await load();
    const calls: string[] = [];

    yuga.with(augment).augment(
      {
        zulu: () => calls.push("zulu"),
        alpha: () => calls.push("alpha"),
        "10": () => calls.push("10"),
        mike: () => calls.push("mike"),
      },
      { quiet: true }
    );

    // NOTE: Integer-like keys come first in an object, the others in the order they were written.
    expect([...new Set(calls)]).toEqual(["10", "zulu", "alpha", "mike"]);
  });

  // NOTE: Node.js only: `vi.resetModules` doesn't reset modules in the browser projects, where the
  // once-per-process warnings of an earlier test are spent already.
  it.runIf(isNode)("should warn once per key, in development, naming the key", async () => {
    const { yuga, augment } = await load();
    const warn = vi.mocked(console.warn);
    const factory = valid(yuga.with(augment));

    factory.augment({ "fix-2551": () => {}, other: () => {} });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]![0]).toContain('yuga.augment "fix-2551"');
    expect(warn.mock.calls[0]![0]).toContain("escape hatch");
    expect(warn.mock.calls[0]![0]).toContain("install addons with `with`");
    expect(warn.mock.calls[1]![0]).toContain('"other"');

    warn.mockClear();
    factory.augment({ "fix-2551": () => {} });
    factory.augment({ later: () => {} });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1]![0]).toContain('"later"');
  });

  it.runIf(isNode)("should silence every key with quiet true, or the listed ones", async () => {
    const { yuga, augment } = await load();
    const warn = vi.mocked(console.warn);
    const factory = valid(yuga.with(augment));

    factory.augment({ a: () => {}, b: () => {} }, { quiet: true });
    expect(warn).not.toHaveBeenCalled();

    factory.augment({ c: () => {}, d: () => {}, e: () => {} }, { quiet: ["c", "e", "unused"] });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('"d"');

    warn.mockClear();
    factory.augment({ f: () => {} }, { quiet: false });
    factory.augment({ g: () => {} }, {});
    factory.augment({ h: () => {} }, { quiet: [] });
    expect(warn).toHaveBeenCalledTimes(3);
  });

  it.runIf(isNode)(
    "should warn when factories exist from before augment was installed, listing the keys",
    async () => {
      const { yuga, augment, setters, chronology } = await load();
      const warn = vi.mocked(console.warn);

      // NOTE: A factory is cached for the same base and addons, these are three different ones.
      yuga.with(setters);
      yuga.with(chronology);
      yuga.with(setters, chronology);
      yuga.with(setters, augment);

      const factory = valid(yuga.with(augment));

      factory.augment(
        { loud: () => {}, hushed: () => {}, "also-loud": () => {} },
        { quiet: ["hushed"] }
      );

      const early = warn.mock.calls.map(([message]) => String(message)).at(-1)!;

      expect(warn).toHaveBeenCalledTimes(3);
      expect(early).toContain('"loud", "also-loud"');
      expect(early).not.toContain("hushed");
      expect(early).toContain("factories were made before `augment` was installed");
      expect(early).toContain("install `augment` before building other factories");

      warn.mockClear();
      factory.augment({ again: () => {} });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toContain('"again"');
    }
  );

  it.runIf(isNode)("should word one earlier factory in the singular", async () => {
    const { yuga, augment, setters } = await load();
    const warn = vi.mocked(console.warn);

    yuga.with(setters);
    yuga.with(augment).augment({ one: () => {} });

    const messages = warn.mock.calls.map(([message]) => String(message));

    expect(messages.some((message) => message.includes("1 factory was made before"))).toBe(true);
  });

  it.runIf(isNode)(
    "should not warn about earlier factories when augment is installed first or every key is quiet",
    async () => {
      const first = await load();
      const warn = vi.mocked(console.warn);

      first.yuga.with(first.augment).with(first.setters);
      first.yuga.with(first.augment).augment({ one: () => {} });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toContain("escape hatch");

      warn.mockClear();

      const late = await load();

      late.yuga.with(late.setters);
      late.yuga.with(late.augment).augment({ one: () => {} }, { quiet: true });
      late.yuga.with(late.augment).augment({ two: () => {} }, { quiet: ["two"] });
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it.runIf(isNode)(
    "should do nothing, silently, for a key applied with the same function",
    async () => {
      const { yuga, augment } = await load();
      const warn = vi.mocked(console.warn);
      const factory = valid(yuga.with(augment));
      const fn = vi.fn<() => void>();

      factory.augment({ same: fn }, { quiet: true });

      const runs = fn.mock.calls.length;

      expect(runs).toBeGreaterThan(0);
      factory.augment({ same: fn });
      factory.augment({ same: fn }, { quiet: true });
      factory.with().augment({ same: fn }, { quiet: false });
      expect(fn).toHaveBeenCalledTimes(runs);
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it.runIf(isNode)(
    "should skip a different function under a key, warning even when quiet",
    async () => {
      const { yuga, augment } = await load();
      const warn = vi.mocked(console.warn);
      const factory = valid(yuga.with(augment));
      const first = vi.fn<() => void>();
      const second = vi.fn<() => void>();

      factory.augment({ taken: first, free: () => {} }, { quiet: true });
      factory.augment({ taken: second, fresh: () => {} }, { quiet: true });
      expect(second).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(
        'yuga.augment "taken" is already applied with a different function; it was skipped (reload to apply the new one, or use another key)'
      );

      warn.mockClear();
      factory.augment({ taken: second }, { quiet: ["taken"] });
      expect(warn).toHaveBeenCalledTimes(1);
    }
  );

  it.runIf(isNode)("should say nothing in production, or without a process", async () => {
    const { yuga, augment, setters } = await load();
    const warn = vi.mocked(console.warn);
    const factory = valid(yuga.with(augment));

    yuga.with(setters);
    vi.stubEnv("NODE_ENV", "production");
    factory.augment({ one: noop });
    factory.augment({ one: () => {} });
    vi.unstubAllEnvs();
    vi.stubGlobal("process", undefined);

    try {
      expect(() => factory.augment({ two: noop, one: () => {} })).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }

    expect(warn).not.toHaveBeenCalled();
  });

  it.runIf(isNode)(
    "should never throw when the options throw, and apply the functions",
    async () => {
      const { yuga, augment } = await load();
      const fn = vi.fn<() => void>();
      const options = <never>{
        get quiet() {
          throw new Error("x");
        },
      };

      expect(() => yuga.with(augment).augment({ key: fn }, options)).not.toThrow();
      expect(fn).toHaveBeenCalled();
    }
  );

  it("should reach every factory of many, and keep up with the ones made later", async () => {
    const { yuga, augment, chronology } = await load();
    const { defineAddon } = await import("@/index.js");
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const factory = valid(yuga.with(augment));
    const base = factory.with(chronology)("2024-05-15").daysInMonth;
    // NOTE: Each addon is new, so each `with` makes a factory (the registry prunes as it grows).
    const made = Array.from({ length: 150 }, () =>
      valid(
        factory.with(
          chronology,
          defineAddon({
            id: "made",
            install() {},
          })
        )
      )
    );

    factory.augment(
      {
        "fn-16": (Class) => addToDaysInMonth(Class, 1),
      },
      { quiet: true }
    );

    const later = valid(
      factory.with(
        chronology,
        defineAddon({
          id: "later",
          install() {},
        })
      )
    );

    expect(made.every((one) => one("2024-05-15").daysInMonth === base + 1)).toBe(true);
    expect(later("2024-05-15").daysInMonth).toBe(base + 1);
  });

  it("should skip an addon, install it with with, and ignore what isn't an object of functions", async () => {
    const { yuga, augment, setters } = await load();
    const ran = vi.fn<() => void>();
    const factory = valid(yuga.with(augment));

    factory.augment({ addon: <never>augment }, { quiet: true });
    factory.augment({ addon: <never>setters, ran }, { quiet: true });
    factory.augment({ notAFunction: <never>1, nothing: <never>null }, { quiet: true });
    factory.augment(<never>null);
    factory.augment(<never>(() => {}));
    expect(ran).toHaveBeenCalled();
    // NOTE: A skipped value doesn't take the key.
    factory.augment({ addon: ran }, { quiet: true });
    expect(ran.mock.calls.length).toBeGreaterThan(1);
  });
});
