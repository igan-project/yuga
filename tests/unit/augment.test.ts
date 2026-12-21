import { beforeEach, describe, expect, it, vi } from "vitest";

type Proto = Record<string, (this: unknown, ...args: unknown[]) => unknown>;

// NOTE: `vi.resetModules` doesn't reset modules in the browser projects (Node.js only), where the
// once-per-process warnings of an earlier test are spent already.
const node = Boolean(
  (<{ process?: { versions?: { node?: string } } }>globalThis).process?.versions?.node
);

const protoOf = (Class: { prototype: unknown }): Proto => <Proto>Class.prototype;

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

  return { yuga, augment, chronology, duration, format, setters, zoneNames };
};

const classOf = (instance: object): { prototype: unknown } =>
  <{ prototype: unknown }>Object.getPrototypeOf(instance).constructor;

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
    const factory = yuga.with(augment);
    const early = factory.with(setters);
    const calls: unknown[] = [];

    factory.augment(
      (Class, root) => {
        calls.push(root);
        protoOf(Class)["augmentedAnswer"] = () => 42;
      },
      { warn: false }
    );

    expect(protoOf(classOf(early("2024-05-15")))["augmentedAnswer"]!()).toBe(42);
    expect(protoOf(classOf(yuga("2024-05-15")))["augmentedAnswer"]!()).toBe(42);
    expect(calls[0]).toBe(yuga);
    // NOTE: Core's once, a factory's own copy of a new name is dropped (core has it).
    expect(Object.hasOwn(<object>classOf(early("2024-05-15")).prototype, "augmentedAnswer")).toBe(
      false
    );
  });

  it("should reach a method an addon installed, once, on factories made before and after", async () => {
    const { yuga, augment, chronology } = await load();
    const factory = yuga.with(augment);
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = factory.with(chronology);
    const base = early("2024-05-15").daysInMonth();

    factory.augment(
      (Class) => {
        const original = protoOf(Class)["daysInMonth"]!;

        protoOf(Class)["daysInMonth"] = function (this: unknown) {
          return <number>original.call(this) + 100;
        };
      },
      { warn: false }
    );

    const later = yuga.with(chronology);
    const chained = early.with(chronology);

    expect(yuga("2024-05-15").daysInMonth()).toBe(base + 100);
    expect(early("2024-05-15").daysInMonth()).toBe(base + 100);
    expect(later("2024-05-15").daysInMonth()).toBe(base + 100);
    expect(chained("2024-05-15").daysInMonth()).toBe(base + 100);
    expect(factory("2024-05-15").daysInMonth()).toBe(base + 100);
  });

  it("should pass a call through the wrapper once, whatever the addons that wrap the method", async () => {
    const { yuga, augment, chronology, duration, setters } = await load();
    const factory = yuga.with(augment);
    const early = factory.with(duration);
    const counts: Record<string, number> = {};

    factory.augment(
      (Class) => {
        for (const name of ["add", "daysInMonth"]) {
          const original = protoOf(Class)[name];

          if (!original) continue;

          protoOf(Class)[name] = function (this: unknown, ...args: unknown[]) {
            counts[name] = (counts[name] ?? 0) + 1;

            return original.apply(this, args);
          };
        }
      },
      { warn: false }
    );

    const calls = (run: () => unknown, name: string) => {
      counts[name] = 0;
      run();

      return counts[name];
    };
    const chained = factory.with(duration).with(setters);
    const both = early.with(chronology);

    expect(calls(() => yuga("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => early("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => chained("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => both("2024-05-15").add(1, "day"), "add")).toBe(1);
    expect(calls(() => both("2024-05-15").daysInMonth(), "daysInMonth")).toBe(1);
  });

  it("should apply to a factory made from a factory", async () => {
    const { yuga, augment, chronology, duration } = await load();
    const factory = yuga.with(augment);
    const child = factory.with(chronology);
    const grandChild = child.with(duration);
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const base = grandChild("2024-05-15").daysInMonth();

    factory.augment(
      (Class) => {
        const original = protoOf(Class)["daysInMonth"]!;

        protoOf(Class)["daysInMonth"] = function (this: unknown) {
          return <number>original.call(this) + 1;
        };
      },
      { warn: false }
    );

    expect(grandChild("2024-05-15").daysInMonth()).toBe(base + 1);
    expect(grandChild.with(chronology)("2024-05-15").daysInMonth()).toBe(base + 1);
  });

  it("should end when a function makes factories", async () => {
    const { yuga, augment, setters, chronology } = await load();
    const factory = yuga.with(augment);
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = factory.with(chronology);
    const base = early("2024-05-15").daysInMonth();
    let runs = 0;

    factory.augment(
      (_, root) => {
        runs++;
        root.with(setters);
      },
      { warn: false }
    );

    expect(runs).toBeGreaterThan(0);
    expect(runs).toBeLessThan(20);
    expect(early("2024-05-15").daysInMonth()).toBe(base);
  });

  it("should give the real class", async () => {
    const { yuga, augment, chronology } = await load();
    const factory = yuga.with(augment);
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const early = factory.with(chronology);
    const base = early("2024-05-15").daysInMonth();
    const results: boolean[] = [];

    factory.augment(
      (Class) => {
        type Constructor = new (epoch: number, zone?: string) => { valueOf(): number };
        const Real = <Constructor>(<unknown>Class);
        const made = new Real(0);
        const Sub = class extends Real {};

        results.push(made instanceof Real, new Sub(1) instanceof Real, made.valueOf() === 0);
      },
      { warn: false }
    );

    expect(results.length).toBeGreaterThan(3);
    expect(results.every(Boolean)).toBe(true);
    expect(early("2024-05-15").daysInMonth()).toBe(base);
  });

  it("should not wrap twice a method a factory's class inherits from core", async () => {
    const { yuga, augment, setters } = await load();
    const factory = yuga.with(augment);
    const early = factory.with(setters);
    let calls = 0;

    factory.augment(
      (Class) => {
        const original = protoOf(Class)["toISOString"]!;

        protoOf(Class)["toISOString"] = function (this: unknown) {
          calls++;

          return original.call(this);
        };
      },
      { warn: false }
    );

    early("2024-05-15").toISOString();
    expect(calls).toBe(1);
  });

  it("should remove an addon's method with delete, falling back to core's or none", async () => {
    const { yuga, augment, format, zoneNames } = await load();
    const factory = yuga.with(augment);
    const withFormat = factory.with(format);
    const withNames = factory.with(zoneNames);

    factory.augment(
      (Class) => {
        delete protoOf(Class)["format"];
        delete protoOf(Class)["toString"];
      },
      { warn: false }
    );

    const later = yuga.with(format);

    expect(() => (<{ format(): string }>(<unknown>withFormat("2024-05-15"))).format()).toThrow(
      TypeError
    );
    expect(() => (<{ format(): string }>(<unknown>later("2024-05-15"))).format()).toThrow(
      TypeError
    );
    expect(withNames("2024-05-15T10:00:00Z").toString()).toBe(
      yuga("2024-05-15T10:00:00Z").toString()
    );
  });

  it("should catch a function that throws, warn once and run the rest", async () => {
    const { yuga, augment, chronology, setters } = await load();
    const warn = vi.mocked(console.warn);
    const factory = yuga.with(augment);
    const ran = vi.fn<() => void>();

    factory.with(chronology);
    factory.with(setters);

    expect(() =>
      factory.augment(
        () => {
          throw new Error("boom");
        },
        ran,
        { warn: false }
      )
    ).not.toThrow();
    expect(ran).toHaveBeenCalled();
    // NOTE: The throw's, once for all the factories; `{ warn: false }` is the escape hatch's.
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockClear();

    expect(() =>
      factory.augment(() => {
        throw new Error("boom");
      })
    ).not.toThrow();
    // NOTE: The escape hatch's warning, and the throw's once for all the factories.
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it.runIf(node)(
    "should warn once, in development, when factories exist from before augment was installed",
    async () => {
      const { yuga, augment, setters } = await load();
      const warn = vi.mocked(console.warn);

      yuga.with(setters);
      yuga.with(setters).with(setters, [setters]);
      yuga.with(setters, augment);

      const factory = yuga.with(augment);

      factory.augment(() => {});

      expect(warn).toHaveBeenCalledTimes(2);
      expect(warn.mock.calls[1]![0]).toContain(
        "factories were made before `augment` was installed"
      );
      expect(warn.mock.calls[1]![0]).toContain("install `augment` before building other factories");

      warn.mockClear();
      factory.augment(() => {});
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it.runIf(node)(
    "should word one earlier factory in the singular, and never throw for options whose warn getter throws",
    async () => {
      const { yuga, augment, setters } = await load();
      const warn = vi.mocked(console.warn);

      yuga.with(setters);

      const factory = yuga.with(augment);

      expect(() =>
        factory.augment(() => {}, <never>{
          get warn() {
            throw new Error("x");
          },
        })
      ).not.toThrow();
      factory.augment(() => {});

      const messages = warn.mock.calls.map(([message]) => String(message));

      expect(messages.some((message) => message.includes("1 factory was made before"))).toBe(true);
    }
  );

  it.runIf(node)(
    "should not warn about earlier factories when augment is installed first or warn is false",
    async () => {
      const first = await load();
      const warn = vi.mocked(console.warn);

      first.yuga.with(first.augment).with(first.setters);
      first.yuga.with(first.augment).augment(() => {});
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toContain("escape hatch");

      warn.mockClear();

      const late = await load();

      late.yuga.with(late.setters);
      late.yuga.with(late.augment).augment(() => {}, { warn: false });
      expect(warn).not.toHaveBeenCalled();
    }
  );

  it("should reach every factory of many, and keep up with the ones made later", async () => {
    const { yuga, augment, chronology } = await load();
    const { defineAddon } = await import("@/index.js");
    // NOTE: Where modules aren't reset between tests (a browser) an earlier test's functions stay on
    // every factory, so a test compares with what a factory gave before its own.
    const factory = yuga.with(augment);
    const base = factory.with(chronology)("2024-05-15").daysInMonth();
    // NOTE: Each addon is new, so each `with` makes a factory (the registry prunes as it grows).
    const made = Array.from({ length: 150 }, () =>
      factory.with(
        chronology,
        defineAddon(() => {})
      )
    );

    factory.augment(
      (Class) => {
        const original = protoOf(Class)["daysInMonth"]!;

        protoOf(Class)["daysInMonth"] = function (this: unknown) {
          return <number>original.call(this) + 1;
        };
      },
      { warn: false }
    );

    const later = factory.with(
      chronology,
      defineAddon(() => {})
    );

    expect(made.every((one) => one("2024-05-15").daysInMonth() === base + 1)).toBe(true);
    expect(later("2024-05-15").daysInMonth()).toBe(base + 1);
  });

  it("should report a promise that rejects, not leave it unhandled", async () => {
    const { yuga, augment } = await load();

    expect(() =>
      yuga.with(augment).augment(() => Promise.reject(new Error("later")), { warn: false })
    ).not.toThrow();
    await Promise.resolve();
  });

  it("should skip an addon, install it with with", async () => {
    const { yuga, augment, setters } = await load();
    const ran = vi.fn<() => void>();

    yuga.with(augment).augment(<never>augment, { warn: false });
    yuga.with(augment).augment(<never>setters, ran, { warn: false });
    expect(ran).toHaveBeenCalled();
  });
});
