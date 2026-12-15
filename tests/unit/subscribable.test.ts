import { subscribable } from "@/extension/subscribable/index.js";
import { yuga } from "@/index.js";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

beforeAll(() => {
  yuga.extend(subscribable);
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
    it("should let the method return, call the others, and rethrow in a microtask", () => {
      const queued: (() => void)[] = [];
      const failure = new Error("failure");

      vi.stubGlobal("queueMicrotask", (task: () => void) => queued.push(task));

      const day = base();
      const second = vi.fn<(...args: unknown[]) => void>();

      day.subscribe(() => {
        throw failure;
      });
      day.subscribe(second);

      const result = day.add(1, "day");

      expect(result.toISOString()).toBe("2024-05-16T10:00:00.000Z");
      expect(second).toHaveBeenCalledOnce();
      expect(queued).toHaveLength(1);
      expect(queued[0]).toThrow(failure);
    });

    it("should surface the error through a real microtask", async () => {
      const day = base();
      const errors: unknown[] = [];
      const failure = new Error("real");
      const queue = globalThis.queueMicrotask;

      vi.stubGlobal("queueMicrotask", (task: () => void) =>
        queue(() => {
          try {
            task();
          } catch (error) {
            errors.push(error);
          }
        })
      );

      day.subscribe(() => {
        throw failure;
      });
      day.add(1, "day");

      expect(errors).toEqual([]);

      await Promise.resolve();

      expect(errors).toEqual([failure]);
    });
  });

  describe("stopping", () => {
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
    it("should use the string @@observable when Symbol.observable is absent", async () => {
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
    it.skipIf(browser)("should use the real symbol when Symbol.observable is present", async () => {
      const observable = Symbol("observable");

      Object.defineProperty(Symbol, "observable", { value: observable, configurable: true });

      try {
        const fresh = await load();
        const day = fresh.utc("2024-05-15");
        const prototype = Object.getPrototypeOf(day);

        expect(prototype[observable]).toBeTypeOf("function");
        expect(prototype["@@observable"]).toBeUndefined();
        expect(prototype[observable].call(day)).toBe(day);
      } finally {
        delete (Symbol as unknown as { observable?: unknown }).observable;
      }
    });

    it("should work as an observable source for a library that calls the key", async () => {
      const fresh = await load();
      const day = fresh.utc("2024-05-15");
      const received: string[] = [];
      // NOTE: What RxJS's `from` does: call the method under the key, then `subscribe` it with an
      // observer.
      const source = (<{ "@@observable"(): yuga.Yuga }>(<unknown>day))["@@observable"]();
      const stop = source.subscribe({ next: (next) => received.push(next.toISOString()) });

      day.add(1, "day");
      stop();
      day.add(1, "day");

      expect(received).toEqual(["2024-05-16T00:00:00.000Z"]);
    });
  });
});
