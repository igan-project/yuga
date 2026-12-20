import { subscribable } from "@/extension/subscribable/index.js";
import { yuga } from "@/index.js";
import { interval } from "@/plugin/interval/index.js";
import { afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";

beforeAll(() => {
  yuga.extend(subscribable);
  yuga.plug(interval);
});

afterEach(() => {
  vi.restoreAllMocks();
  // cspell:words unstub
  vi.unstubAllGlobals();
});

type Call = [next: string, previous: string];

/**
 * Subscribes to an instance and collects `[next, previous]` as ISO strings.
 */
const watch = (day: yuga.Yuga, options?: { deep?: boolean }) => {
  const calls: Call[] = [];
  const stop = day.subscribe(
    (next, previous) => calls.push([next.toISOString(), previous.toISOString()]),
    options
  );

  return { calls, stop };
};

const replacement = () => "replaced";

const base = () => yuga.utc("2024-05-15T10:00:00.000Z");

/**
 * Loads fresh copies of the modules, so the observable key is read again.
 */
const browser = typeof window !== "undefined";

const load = async () => {
  vi.resetModules();

  const { yuga: fresh } = await import("@/index.js");
  const { subscribable: fresher } = await import("@/extension/subscribable/index.js");

  fresh.extend(fresher);

  return fresh;
};

const addMax = () => {
  yuga.extend((_, yugaClass) => {
    Object.assign(yugaClass.prototype, {
      clamp(this: yuga.Yuga, _min: yuga.Yuga, max: yuga.Yuga) {
        return max;
      },
    });
  });
};

type Clamp = { clamp(min: yuga.Yuga, max: yuga.Yuga): yuga.Yuga };

describe("subscribable", () => {
  describe("what notifies", () => {
    it("should call the subscriber with (next, previous) for add, startOf and tz", () => {
      const day = base();
      const { calls } = watch(day);

      const added = day.add(1, "day");
      day.startOf("month");
      const zoned = day.tz("Asia/Tokyo");

      expect(calls).toEqual([
        [added.toISOString(), "2024-05-15T10:00:00.000Z"],
        ["2024-05-01T00:00:00.000Z", "2024-05-15T10:00:00.000Z"],
        [zoned.toISOString(), "2024-05-15T10:00:00.000Z"],
      ]);
      expect(added.toISOString()).toBe("2024-05-16T10:00:00.000Z");
    });

    it("should not notify, or recurse, for another receiver of a wrapped method", () => {
      const day = base();
      const { calls } = watch(day);
      const child = Object.create(day) as typeof day;
      const other = base();

      expect(child.add(1, "day").toISOString()).toBe("2024-05-16T10:00:00.000Z");
      expect(
        (day.add as (this: typeof day, ...args: unknown[]) => typeof day)
          .call(other, 2, "day")
          .toISOString()
      ).toBe("2024-05-17T10:00:00.000Z");
      expect(calls).toEqual([]);
    });

    it("should pass the instances themselves, and the method still returns its result", () => {
      const day = base();
      const received: yuga.Yuga[][] = [];

      day.subscribe((...args) => received.push(args));

      const next = day.add(1, "day");

      expect(received).toHaveLength(1);
      expect(received[0]![0]).toBe(next);
      expect(received[0]![1]).toBe(day);
      expect(next.valueOf()).toBe(day.valueOf() + 864e5);
    });

    it("should not notify for getters and formatting", () => {
      const day = base();
      const { calls } = watch(day);

      day.year();
      day.month();
      day.format("YYYY-MM-DD");
      day.valueOf();
      day.toISOString();
      day.isValid();
      day.isBefore(yuga.utc("2025-01-01"));

      expect(calls).toEqual([]);
    });

    it("should notify for clone, which returns a new instance", () => {
      const day = base();
      const { calls } = watch(day);

      day.clone();

      expect(calls).toEqual([["2024-05-15T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
    });

    it("should notify once for a method that calls others of the same instance", () => {
      const day = base();
      const { calls } = watch(day);

      day.startOf("week");
      day.endOf("year");
      day.set("month", 1);

      expect(calls).toHaveLength(3);
    });

    it("should not notify an unsubscribed instance or its results", () => {
      const day = base();
      const other = base();
      const { calls } = watch(other);

      day.add(1, "day").startOf("month");
      day.tz("Asia/Tokyo");

      expect(calls).toEqual([]);
      expect(Object.getOwnPropertyNames(day).includes("add")).toBe(false);
    });

    it("should leave the results of a stopped or non-deep subscription without wrappers", () => {
      const day = base();
      const stop = day.subscribe(() => {});

      stop();

      const stopped = day.add(1, "day").add(1, "day");
      const shallow = base();

      shallow.subscribe(() => {});

      const derived = shallow.add(1, "day");

      expect(Object.getOwnPropertyNames(stopped).includes("add")).toBe(false);
      expect(Object.getOwnPropertyNames(derived).includes("add")).toBe(false);
      expect(Object.getOwnPropertyNames(derived.add(1, "day")).includes("add")).toBe(false);
    });

    it("should notify once when a subscriber calls a method of the previous instance", () => {
      const day = base();
      const calls: string[] = [];

      day.subscribe((next, previous) => {
        calls.push(next.toISOString());
        previous.startOf("day");
      });

      expect(() => day.add(1, "hour")).not.toThrow();
      expect(calls).toEqual(["2024-05-15T11:00:00.000Z"]);

      day.add(1, "hour");

      expect(calls).toHaveLength(2);
    });

    it("should not patch the prototype", () => {
      const before = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(base()), "add");

      watch(base());

      expect(Object.getOwnPropertyDescriptor(Object.getPrototypeOf(base()), "add")).toStrictEqual(
        before
      );
    });
  });

  describe("deep", () => {
    it("should notify once for a chain without deep", () => {
      const day = base();
      const { calls } = watch(day);

      day.add(1, "day").startOf("month");

      expect(calls).toEqual([["2024-05-16T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
    });

    it("should notify twice for a chain with deep", () => {
      const day = base();
      const { calls } = watch(day, { deep: true });

      day.add(1, "day").startOf("month");

      expect(calls).toEqual([
        ["2024-05-16T10:00:00.000Z", "2024-05-15T10:00:00.000Z"],
        ["2024-05-01T00:00:00.000Z", "2024-05-16T10:00:00.000Z"],
      ]);
    });

    it("should remove a deep subscriber everywhere with one stop", () => {
      const day = base();
      const { calls, stop } = watch(day, { deep: true });
      const next = day.add(1, "day");

      next.add(1, "day");
      stop();
      next.add(1, "day");
      day.add(1, "day");

      expect(calls).toHaveLength(2);
    });

    it("should only follow the deep subscribers down a chain", () => {
      const day = base();
      const shallow = watch(day);
      const deep = watch(day, { deep: true });

      day.add(1, "day").add(1, "day");

      expect(shallow.calls).toHaveLength(1);
      expect(deep.calls).toHaveLength(2);
    });
  });

  describe("subscribers", () => {
    it("should call several subscribers in the order they subscribed", () => {
      const day = base();
      const order: number[] = [];

      day.subscribe(() => order.push(1));
      day.subscribe(() => order.push(2));
      day.subscribe(() => order.push(3), { deep: true });

      day.add(1, "day");

      expect(order).toEqual([1, 2, 3]);
    });

    it("should call a subscriber before the method returns", () => {
      const day = base();
      let called = false;

      day.subscribe(() => {
        called = true;
      });
      day.add(1, "day");

      expect(called).toBe(true);
    });

    it("should accept an observer object and ignore everything but next", () => {
      const day = base();
      const next = vi.fn<(...args: unknown[]) => void>();
      const complete = vi.fn<(...args: unknown[]) => void>();
      const error = vi.fn<(...args: unknown[]) => void>();

      day.subscribe({ next, complete, error } as never);
      day.subscribe({} as never);
      day.subscribe(null as never);

      const result = day.add(1, "day");

      expect(next).toHaveBeenCalledExactlyOnceWith(result, day);
      expect(complete).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
    });

    it("should call the next of an observer with the observer as this", () => {
      const day = base();
      const observer = {
        seen: 0,
        next(this: { seen: number }) {
          this.seen++;
        },
      };

      day.subscribe(observer);
      day.add(1, "day");

      expect(observer.seen).toBe(1);
    });

    it("should pass an invalid date to next like any other", () => {
      const day = yuga.utc("not a date");
      const received: yuga.Yuga[] = [];

      day.subscribe((next) => received.push(next));

      const result = day.clone();

      expect(received).toHaveLength(1);
      expect(received[0]!.isValid()).toBe(false);
      expect(result.isValid()).toBe(false);
    });

    it("should notify for a method added by an extension installed after this one", () => {
      yuga.extend((_, yugaClass) => {
        Object.assign(yugaClass.prototype, {
          nextWeekLater(this: yuga.Yuga) {
            return this.add(1, "week");
          },
        });
      });

      const day = base();
      const { calls } = watch(day);

      (day as unknown as { nextWeekLater(): yuga.Yuga }).nextWeekLater();

      expect(calls).toEqual([["2024-05-22T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
    });
  });

  describe("a subscriber that throws", () => {
    it("should let the method return, call the others, and report the error with reportError", () => {
      const report = vi.fn<(error: unknown) => void>();
      const failure = new Error("failure");

      vi.stubGlobal("reportError", report);

      // NOTE: A page has these, Node and Deno don't.
      if (!browser) {
        vi.stubGlobal("window", {});
        vi.stubGlobal("document", {});
      }

      const day = base();
      const second = vi.fn<(...args: unknown[]) => void>();

      day.subscribe(() => {
        throw failure;
      });
      day.subscribe(second);

      const result = day.add(1, "day");

      expect(result.toISOString()).toBe("2024-05-16T10:00:00.000Z");
      expect(second).toHaveBeenCalledOnce();
      expect(report).toHaveBeenCalledExactlyOnceWith(failure);
    });

    it("should fall back to console.error without reportError, and never throw", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const failure = new Error("failure");

      vi.stubGlobal("reportError", undefined);

      const day = base();

      day.subscribe(() => {
        throw failure;
      });

      expect(() => day.add(1, "day")).not.toThrow();

      // NOTE: Nothing is rethrown later either, an uncaught error would end a Node process.
      await Promise.resolve();

      expect(error).toHaveBeenCalledExactlyOnceWith(failure);
    });
  });

  describe("a subscriber that throws outside a page", () => {
    it.skipIf(browser)("should log with console.error even when reportError exists", () => {
      const report = vi.fn<(error: unknown) => void>();
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const failure = new Error("failure");

      // NOTE: Deno has `reportError` and no `window`, where a reported error ends the process.
      vi.stubGlobal("reportError", report);

      const day = base();

      day.subscribe(() => {
        throw failure;
      });

      expect(() => day.add(1, "day")).not.toThrow();
      expect(report).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledExactlyOnceWith(failure);
    });
  });

  describe("a subscriber that throws with only part of a page", () => {
    it.skipIf(browser).each([
      ["window", true, undefined, {}],
      ["document", true, {}, undefined],
      ["reportError", false, {}, {}],
    ])("should log with console.error when only the %s is missing", (_name, has, win, doc) => {
      const report = vi.fn<(error: unknown) => void>();
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const failure = new Error("failure");

      vi.stubGlobal("reportError", has ? report : undefined);
      vi.stubGlobal("window", win);
      vi.stubGlobal("document", doc);

      const day = base();

      day.subscribe(() => {
        throw failure;
      });

      expect(() => day.add(1, "day")).not.toThrow();
      if (has) expect(report).not.toHaveBeenCalled();
      expect(error).toHaveBeenCalledExactlyOnceWith(failure);
    });
  });

  describe("an observer without a function next", () => {
    it("should be ignored, without reporting an error", () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const report = vi.fn<(error: unknown) => void>();

      vi.stubGlobal("reportError", report);

      const day = base();

      day.subscribe({});
      day.subscribe(<never>{ complete: () => {} });
      day.subscribe(<never>{ next: 1 });
      day.add(1, "day");

      expect(error).not.toHaveBeenCalled();
      expect(report).not.toHaveBeenCalled();
    });
  });

  describe("a subscriber stopped during a notification", () => {
    it("should not call a later subscriber the one before it stopped", () => {
      const day = base();
      const later = vi.fn<(...args: unknown[]) => void>();
      const stops: (() => void)[] = [];

      day.subscribe(() => stops.forEach((stop) => stop()));
      stops.push(day.subscribe(later));
      day.add(1, "day");

      expect(later).not.toHaveBeenCalled();
    });

    it("should not follow a stopped deep subscriber onto the result", () => {
      const day = base();
      const later = vi.fn<(...args: unknown[]) => void>();
      const stops: (() => void)[] = [];

      day.subscribe(() => stops.forEach((stop) => stop()));
      stops.push(day.subscribe(later, { deep: true }));

      const result = day.add(1, "day");

      result.add(1, "day");

      expect(later).not.toHaveBeenCalled();
    });
  });

  describe("subscribing during a notification", () => {
    it("should not give the notification in flight to a subscriber added by a subscriber", () => {
      const day = base();
      const added = vi.fn<(...args: unknown[]) => void>();
      let once = true;

      day.subscribe(() => {
        if (!once) return;
        once = false;
        day.subscribe(added);
      });

      day.add(1, "day");

      expect(added).not.toHaveBeenCalled();

      day.add(1, "day");

      expect(added).toHaveBeenCalledTimes(1);
    });

    it("should return when a subscriber subscribes itself again", () => {
      const day = base();
      let runs = 0;

      day.subscribe(function again() {
        runs++;
        day.subscribe(again);
      });

      expect(() => day.add(1, "day")).not.toThrow();
      expect(runs).toBe(1);

      day.add(1, "day");

      expect(runs).toBe(3);
    });

    it("should not follow a subscriber added during the notification with a deep one", () => {
      const day = base();
      const added = vi.fn<(...args: unknown[]) => void>();
      let once = true;

      day.subscribe(
        () => {
          if (!once) return;
          once = false;
          day.subscribe(added, { deep: true });
        },
        { deep: true }
      );

      day.add(1, "day").add(1, "day");

      expect(added).not.toHaveBeenCalled();
    });
  });

  describe("a result that is frozen or already subscribed", () => {
    it("should not throw for a frozen result with a deep subscription", () => {
      addMax();

      const day = base();
      const fn = vi.fn<(...args: unknown[]) => void>();

      day.subscribe(fn, { deep: true });

      const max = Object.freeze(base().add(1, "day"));

      expect(() => (day as unknown as Clamp).clamp(day, max)).not.toThrow();
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it("should notify once per call on a result that already has the subscription", () => {
      addMax();

      const day = base();
      const max = base().add(1, "day");
      const fn = vi.fn<(...args: unknown[]) => void>();

      day.subscribe(fn, { deep: true });

      for (let i = 0; i < 3; i++) (day as unknown as Clamp).clamp(day, max);

      expect(fn).toHaveBeenCalledTimes(3);

      fn.mockClear();
      max.add(1, "day");

      expect(fn).toHaveBeenCalledTimes(1);
    });
  });

  describe("a frozen instance", () => {
    it("should return a stop function that does nothing, and not break later subscriptions", () => {
      const day = Object.freeze(base());
      const stop = day.subscribe(() => {});

      expect(() => stop()).not.toThrow();
      expect(stop.unsubscribe).toBe(stop);
      expect(() => day.add(1, "day")).not.toThrow();

      const sealed = Object.preventExtensions(base());

      expect(() => sealed.subscribe(() => {})()).not.toThrow();

      const other = base();
      const { calls } = watch(other);

      other.add(1, "day");

      expect(calls).toHaveLength(1);
    });
  });

  describe("internal calls", () => {
    it("should not notify when an interval reads the bounds of a subscribed instance", () => {
      const start = base();
      const end = start.add(2, "day");
      const { calls } = watch(start);
      const watched = watch(end);
      const value = yuga.interval(start, end);

      expect(value.isSame(yuga.interval(start, end), "day")).toBe(true);
      expect(value.isSame(yuga.interval(start.add(1, "day"), end), "day")).toBe(false);
      expect(calls).toHaveLength(1);
      expect(watched.calls).toHaveLength(0);
    });
  });

  describe("interval and the instances it is given", () => {
    it("should not notify when an interval is made of a duration or moved to another zone", () => {
      const day = base();
      const { calls } = watch(day);

      expect(yuga.interval({ start: day, duration: "P1D" }).end.toISOString()).toBe(
        "2024-05-16T10:00:00.000Z"
      );
      expect(yuga.interval({ start: day, duration: "P1M2DT3H" }).isValid()).toBe(true);
      expect(yuga.interval({ duration: "P1D", end: day }).isValid()).toBe(true);
      expect(calls).toHaveLength(0);

      const end = base().add(1, "day");
      const stopped = watch(end);
      const value = yuga.interval(day, end);

      value.tz("Asia/Tokyo");
      value.utc();
      value.local();
      value.locale("en");

      expect(calls).toHaveLength(0);
      expect(stopped.calls).toHaveLength(0);
    });

    it("should read the end through its own prototype", () => {
      const start = base();
      const end = base().add(1, "day").add(1, "hour");
      const proto = Object.create(Object.getPrototypeOf(end));
      const endOf = vi.fn<(...args: unknown[]) => unknown>(proto.endOf);

      proto.endOf = endOf;
      Object.setPrototypeOf(end, proto);

      expect(yuga.interval(start, end).isSame(yuga.interval(start, end), "day")).toBe(true);
      expect(endOf).toHaveBeenCalled();
    });
  });

  describe("extensions installed after subscribing", () => {
    it("should run the implementation an extension installed after subscribing", () => {
      const day = base();
      const { calls } = watch(day);
      const prototype = Object.getPrototypeOf(day);
      const original = Object.getOwnPropertyDescriptor(prototype, "add")!;

      try {
        yuga.extend((_, yugaClass) => {
          Object.assign(yugaClass.prototype, {
            add(this: yuga.Yuga) {
              return this.clone();
            },
          });
        });

        const result = day.add(1, "day");

        expect(result.toISOString()).toBe("2024-05-15T10:00:00.000Z");
        expect(calls).toEqual([["2024-05-15T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
      } finally {
        Object.defineProperty(prototype, "add", original);
      }
    });
  });

  describe("stopping", () => {
    it("should have unsubscribe, the same function as the stop", () => {
      const day = base();
      const { calls, stop } = watch(day);

      expect(stop.unsubscribe).toBe(stop);

      stop.unsubscribe();
      day.add(1, "day");

      expect(calls).toEqual([]);
    });

    it("should stop notifying, and do nothing when called twice", () => {
      const day = base();
      const { calls, stop } = watch(day);
      const other = watch(day);

      day.add(1, "day");
      stop();
      stop();
      day.add(1, "day");

      expect(calls).toHaveLength(1);
      expect(other.calls).toHaveLength(2);
    });

    it("should have Symbol.dispose that does the same when the runtime has it", () => {
      expect(typeof Symbol.dispose).toBe("symbol");

      const day = base();
      const { calls, stop } = watch(day);

      expect(stop[Symbol.dispose]).toBeTypeOf("function");

      stop[Symbol.dispose]!();
      stop();
      day.add(1, "day");

      expect(calls).toEqual([]);
    });

    it("should unsubscribe at the end of a using block", () => {
      const day = base();
      const calls: unknown[] = [];

      {
        using subscription = day.subscribe((next) => calls.push(next)) as Disposable;

        expect(subscription).toBeTypeOf("function");

        day.add(1, "day");
      }

      day.add(1, "day");

      expect(calls).toHaveLength(1);
    });

    it("should be a plain function without Symbol.dispose", () => {
      // NOTE: The symbol is read when subscribing, `Symbol.dispose` itself can't be redefined.
      vi.stubGlobal(
        "Symbol",
        Object.assign(() => {}, { ...Symbol, dispose: undefined })
      );

      const day = base();
      const { calls, stop } = watch(day);

      expect(Object.getOwnPropertySymbols(stop)).toEqual([]);

      day.add(1, "day");
      stop();
      stop();
      day.add(1, "day");

      expect(calls).toHaveLength(1);
    });
  });

  describe("the observable key", () => {
    it("should answer to @@observable when Symbol.observable is absent", async () => {
      expect((Symbol as unknown as { observable?: unknown }).observable).toBeUndefined();

      const fresh = await load();
      const day = fresh.utc("2024-05-15");
      const prototype = Object.getPrototypeOf(day);

      expect(prototype["@@observable"]).toBeTypeOf("function");
      expect(day["@@observable" as keyof typeof day]).toBeTypeOf("function");
      expect((<{ "@@observable"(): unknown }>(<unknown>day))["@@observable"]()).toBe(day);
    });

    // NOTE: A browser doesn't load the module again (`vi.resetModules` only clears Node's), so it
    // keeps the key it read first.
    it.skipIf(browser)(
      "should answer to both the real symbol and @@observable when it is present",
      async () => {
        const observable = Symbol("observable");

        Object.defineProperty(Symbol, "observable", {
          value: observable,
          configurable: true,
        });

        try {
          const fresh = await load();
          const day = fresh.utc("2024-05-15");
          const prototype = Object.getPrototypeOf(day);

          expect(prototype[observable]).toBeTypeOf("function");
          expect(prototype["@@observable"]).toBeTypeOf("function");
          expect(prototype[observable].call(day)).toBe(day);
          expect(prototype["@@observable"].call(day)).toBe(day);
        } finally {
          delete (Symbol as unknown as { observable?: unknown }).observable;
        }
      }
    );

    // NOTE: A polyfill loaded after this library but before RxJS: the symbol is read when the
    // extension is installed.
    it.skipIf(browser)(
      "should answer to a Symbol.observable defined after the module was imported",
      async () => {
        vi.resetModules();

        const { yuga: fresh } = await import("@/index.js");
        const { subscribable: fresher } = await import("@/extension/subscribable/index.js");
        const observable = Symbol("observable");

        Object.defineProperty(Symbol, "observable", { value: observable, configurable: true });

        try {
          fresh.extend(fresher);

          const day = fresh.utc("2024-05-15");
          const key = observable as unknown as "@@observable";

          expect(day[key]()).toBe(day);
          expect(Object.getPrototypeOf(day)["@@observable"]).toBeTypeOf("function");
        } finally {
          delete (Symbol as unknown as { observable?: unknown }).observable;
        }
      }
    );

    it("should work as an observable source for a library that calls the key", async () => {
      const fresh = await load();
      const day = fresh.utc("2024-05-15");
      const received: string[] = [];
      // NOTE: What RxJS's `from` does: call the method under the key, then `subscribe` it with an
      // observer.
      const source = (<{ "@@observable"(): yuga.Yuga }>(<unknown>day))["@@observable"]();
      const stop = source.subscribe({
        next: (next) => received.push(next.toISOString()),
      });

      day.add(1, "day");
      stop();
      day.add(1, "day");

      expect(received).toEqual(["2024-05-16T00:00:00.000Z"]);
    });
  });

  describe("what is wrapped", () => {
    it("should call a subscriber only for a method that returns another instance", () => {
      onTestFinished(() => {
        // NOTE: The prototype is shared, nothing is to be left on it.
        delete (<Record<string, unknown>>Object.getPrototypeOf(base()))["self"];
        delete (<Record<string, unknown>>Object.getPrototypeOf(base()))["tag"];
      });
      yuga.extend((_, yugaClass) => {
        Object.assign(yugaClass.prototype, {
          self(this: yuga.Yuga) {
            return this;
          },
          tag(this: yuga.Yuga) {
            return "tag";
          },
        });
      });

      const day = base();
      const received: unknown[] = [];

      day.subscribe((next) => received.push(next));

      // NOTE: Not an instance (a string, a number, a boolean, a date), and the same instance.
      (<yuga.Yuga & { self(): yuga.Yuga; tag(): string }>day).tag();
      (<yuga.Yuga & { self(): yuga.Yuga; tag(): string }>day).self();
      day.format();
      day.valueOf();
      day.isValid();
      day.toDate();

      expect(received).toEqual([]);

      day.add(1, "day");

      expect(received).toHaveLength(1);
    });

    it("should leave the methods the subscribe key and the constructor are, as they are", () => {
      const day = base();
      const proto = Object.getPrototypeOf(day);

      day.subscribe(() => {});

      expect(day.constructor).toBe(proto.constructor);
      expect(day.subscribe).toBe(proto.subscribe);
    });

    it("should leave a value that isn't a method as it is", () => {
      onTestFinished(() => {
        delete (<Record<string, unknown>>Object.getPrototypeOf(base()))["answer"];
        delete (<Record<string, unknown>>Object.getPrototypeOf(base()))["lazy"];
      });
      yuga.extend((_, yugaClass) => {
        Object.defineProperties(yugaClass.prototype, {
          answer: { value: 42, configurable: true, writable: true },
          lazy: { get: () => "lazy", configurable: true },
        });
      });

      const day = <yuga.Yuga & { answer: number; lazy: string }>base();

      day.subscribe(() => {});

      expect(day.answer).toBe(42);
      expect(day.lazy).toBe("lazy");
    });

    it("should let a subscribed instance have a method replaced and deleted", () => {
      const day = base();

      day.subscribe(() => {});

      const proto = Object.getPrototypeOf(day);
      (<{ add: unknown }>(<unknown>day)).add = replacement;

      expect(day.add).toBe(replacement);
      expect(<unknown>day.add(1, "day")).toBe("replaced");

      delete (<{ add?: unknown }>(<unknown>day)).add;

      expect(day.add(1, "day").valueOf()).toBe(proto.add.call(day, 1, "day").valueOf());

      Object.defineProperty(day, "startOf", { value: () => "redefined" });

      expect(day.startOf("day")).toBe("redefined");
    });
  });
});
