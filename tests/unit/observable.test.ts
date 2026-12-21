import { yuga } from "@/index.js";
import { observable } from "@/plugin/observable/index.js";
import { recurrence } from "@/plugin/recurrence/index.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

yuga.plug(recurrence);
yuga.plug(observable);

const browser = typeof window !== "undefined";
const max = 2 ** 31 - 1;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  // cspell:words unstub
  vi.unstubAllGlobals();
});

const daily = (count: number) =>
  yuga.recurrence({ frequency: "daily", count }, yuga.tz("2024-05-15 10:00", "UTC"));

const at = (iso: string) => vi.setSystemTime(new Date(iso));

/**
 * Subscribes to a source and collects what it emits as ISO strings.
 */
const collect = (source: yuga.Source<yuga.Yuga>) => {
  const times: string[] = [];
  const stop = source.subscribe((now) => times.push(now.toISOString()));

  return { times, stop };
};

/**
 * Loads fresh copies of the modules and installs the plugins in the order given.
 */
const load = async (...order: ("observable" | "recurrence")[]) => {
  vi.resetModules();

  const { yuga: fresh } = await import("@/index.js");
  const modules = {
    observable: (await import("@/plugin/observable/index.js")).observable,
    recurrence: (await import("@/plugin/recurrence/index.js")).recurrence,
  };

  for (const name of order) fresh.plug(<yuga.Plugin<undefined>>modules[name]);

  return fresh;
};

describe("observable", () => {
  describe("yuga.every boundaries", () => {
    it("should emit at the next second, not a second after subscribing", () => {
      at("2024-05-15T10:20:30.500Z");

      const { times } = collect(yuga.every("second", { zone: "UTC" }));

      vi.advanceTimersByTime(499);
      expect(times).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(times).toEqual(["2024-05-15T10:20:31.000Z"]);
      vi.advanceTimersByTime(2000);
      expect(times).toEqual([
        "2024-05-15T10:20:31.000Z",
        "2024-05-15T10:20:32.000Z",
        "2024-05-15T10:20:33.000Z",
      ]);
    });

    it.each([
      ["minute", "2024-05-15T10:20:30.500Z", 29_500, "2024-05-15T10:21:00.000Z"],
      ["hour", "2024-05-15T10:20:30.500Z", 39 * 60_000 + 29_500, "2024-05-15T11:00:00.000Z"],
      [
        "day",
        "2024-05-15T10:20:30.500Z",
        13 * 3_600_000 + 39 * 60_000 + 29_500,
        "2024-05-16T00:00:00.000Z",
      ],
      [
        "week",
        "2024-05-15T10:00:00.000Z",
        3 * 86_400_000 + 14 * 3_600_000,
        "2024-05-19T00:00:00.000Z",
      ],
    ] as const)("should emit at the boundary of a %s", (unit, now, wait, expected) => {
      at(now);

      const { times } = collect(yuga.every(unit, { zone: "UTC" }));

      vi.advanceTimersByTime(wait - 1);
      expect(times).toEqual([]);
      vi.advanceTimersByTime(1);
      expect(times).toEqual([expected]);
    });

    it("should emit instances in the zone of the source, with the global locale", () => {
      at("2024-05-15T10:20:30.500Z");

      const seen: yuga.Yuga[] = [];

      yuga.every("minute", { zone: "Asia/Tokyo" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(29_500);

      expect(seen[0]!.format("YYYY-MM-DD HH:mm:ss Z")).toBe("2024-05-15 19:21:00 +09:00");
      expect(seen[0]!.locale()).toBe(yuga().locale());
    });

    it("should follow the 23-hour day of a spring forward in Paris", () => {
      // NOTE: 00:30 on 2024-03-31, the day lasts until 22:00 UTC on the same date.
      at("2024-03-30T23:30:00.000Z");

      const seen: yuga.Yuga[] = [];

      yuga.every("day", { zone: "Europe/Paris" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(22.5 * 3_600_000 - 1);
      expect(seen).toHaveLength(0);
      vi.advanceTimersByTime(1);

      expect(seen.map((now) => now.format("YYYY-MM-DD HH:mm"))).toEqual(["2024-04-01 00:00"]);
      expect(seen[0]!.toISOString()).toBe("2024-03-31T22:00:00.000Z");
    });

    it("should follow the 25-hour day of a fall back in Paris", () => {
      at("2024-10-26T21:30:00.000Z");

      const seen: yuga.Yuga[] = [];

      yuga.every("day", { zone: "Europe/Paris" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(30 * 60_000);
      vi.advanceTimersByTime(25 * 3_600_000);

      expect(seen.map((now) => now.toISOString())).toEqual([
        "2024-10-26T22:00:00.000Z",
        "2024-10-27T23:00:00.000Z",
      ]);
      expect(seen.map((now) => now.format("YYYY-MM-DD HH:mm"))).toEqual([
        "2024-10-27 00:00",
        "2024-10-28 00:00",
      ]);
    });

    it("should emit the hour after a gap at its wall-clock time", () => {
      // NOTE: 01:30 on 2024-03-31 in Paris, 02:00 does not exist and 03:00 comes an hour later.
      at("2024-03-31T00:30:00.000Z");

      const seen: yuga.Yuga[] = [];

      yuga.every("hour", { zone: "Europe/Paris" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(30 * 60_000);
      vi.advanceTimersByTime(3_600_000);

      expect(seen.map((now) => now.format("HH:mm"))).toEqual(["03:00", "04:00"]);
    });

    it("should re-arm a month and a year over setTimeout's limit", () => {
      at("2024-01-01T00:00:01.000Z");

      const timeout = vi.spyOn(globalThis, "setTimeout");
      const month = collect(yuga.every("month", { zone: "UTC" }));
      const year = collect(yuga.every("year", { zone: "UTC" }));

      expect(timeout.mock.calls.map(([, delay]) => delay)).toEqual([max, max]);
      vi.advanceTimersByTime(max);
      expect(month.times).toEqual([]);
      expect(vi.getTimerCount()).toBe(2);
      vi.advanceTimersByTime(31 * 86_400_000 - 1000 - max);
      expect(month.times).toEqual(["2024-02-01T00:00:00.000Z"]);
      expect(year.times).toEqual([]);
      vi.advanceTimersByTime(335 * 86_400_000);
      expect(year.times).toEqual(["2025-01-01T00:00:00.000Z"]);
      expect(month.times).toHaveLength(12);
    });

    it("should realign after the clock jumps forward, without replaying missed boundaries", () => {
      at("2024-05-15T10:20:30.500Z");

      const { times } = collect(yuga.every("minute", { zone: "UTC" }));

      at("2024-05-15T10:25:10.000Z");
      vi.advanceTimersByTime(29_500);
      // NOTE: Late, the timer fires at 10:25:39.500 and the next boundary is 10:26.
      expect(times).toEqual(["2024-05-15T10:25:39.500Z"]);
      vi.advanceTimersByTime(20_500);
      expect(times).toEqual(["2024-05-15T10:25:39.500Z", "2024-05-15T10:26:00.000Z"]);
    });

    it("should plan again when the clock jumps back", () => {
      at("2024-05-15T10:20:30.500Z");

      const { times } = collect(yuga.every("minute", { zone: "UTC" }));

      at("2024-05-15T09:00:00.000Z");
      vi.advanceTimersByTime(29_500);
      expect(times).toEqual([]);
      vi.advanceTimersByTime(30_500);
      expect(times).toEqual(["2024-05-15T09:01:00.000Z"]);
    });

    it("should end at once for an unknown zone or unit, without a timer", () => {
      const complete = vi.fn<() => void>();
      const next = vi.fn<() => void>();

      yuga.every("minute", { zone: "Nowhere/Land" }).subscribe({ next, complete });
      yuga.every(<"minute">"fortnight").subscribe({ next, complete });

      expect(complete).toHaveBeenCalledTimes(2);
      expect(next).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("a day without a midnight", () => {
    it.each(["day", "week"] as const)(
      "should have the %s boundary at local midnight after a DST gap day",
      (unit) => {
        // America/Santiago skips midnight on 2024-09-08 (the day starts at 01:00).
        at("2024-09-08T12:00:00Z");

        const seen: string[] = [];

        yuga
          .every(unit, { zone: "America/Santiago" })
          .subscribe((now) => seen.push(now.format("YYYY-MM-DD HH:mm")));
        vi.advanceTimersByTime(8 * 24 * 3600_000);

        expect(seen[0]).toMatch(/^2024-09-\d\d 00:00$/);
        expect(seen[0]).toBe(unit === "day" ? "2024-09-09 00:00" : seen[0]);
      }
    );
  });

  describe("subscribing", () => {
    it("should hold no timer until the first subscriber, and clear it when the last leaves", () => {
      const clock = yuga.every("second");

      expect(vi.getTimerCount()).toBe(0);

      const first = clock.subscribe(() => {});
      const second = clock.subscribe(() => {});

      expect(vi.getTimerCount()).toBe(1);
      first();
      expect(vi.getTimerCount()).toBe(1);
      second();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should call the subscribers in the order they subscribed", () => {
      const calls: string[] = [];
      const clock = yuga.every("second");

      clock.subscribe(() => calls.push("a"));
      clock.subscribe({ next: () => calls.push("b") });
      clock.subscribe(() => calls.push("c"));
      vi.advanceTimersByTime(1000);

      expect(calls).toEqual(["a", "b", "c"]);
    });

    it("should pass its subscribe on as is, and accept an observer without next", () => {
      const { subscribe } = yuga.every("second");
      const calls: number[] = [];

      subscribe((now) => calls.push(now.valueOf()));
      subscribe({});
      subscribe(<never>null);
      vi.advanceTimersByTime(1000);

      expect(calls).toHaveLength(1);
    });

    it("should stop a subscriber stopped by an earlier one in the same round", () => {
      const clock = yuga.every("second");
      const second = vi.fn<() => void>();
      const stops: (() => void)[] = [];

      stops.push(clock.subscribe(() => stops[1]!()));
      stops.push(clock.subscribe(second));
      vi.advanceTimersByTime(1000);

      expect(second).not.toHaveBeenCalled();
    });

    it("should call a subscriber that subscribes during a round from the next one", () => {
      const clock = yuga.every("second");
      const late = vi.fn<() => void>();
      let added = false;

      clock.subscribe(() => {
        if (!added) clock.subscribe(late);

        added = true;
      });
      vi.advanceTimersByTime(1000);
      expect(late).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(late).toHaveBeenCalledTimes(1);
    });

    it("should do nothing when the stop function is called twice", () => {
      const clock = yuga.every("second");
      const other = clock.subscribe(() => {});
      const stop = clock.subscribe(() => {});

      stop();
      stop();
      expect(vi.getTimerCount()).toBe(1);
      other();
      expect(vi.getTimerCount()).toBe(0);
    });

    it.skipIf(typeof Symbol.dispose === "undefined")("should be disposable", () => {
      const stop = yuga.every("second").subscribe(() => {});

      expect(stop[Symbol.dispose]).toBeTypeOf("function");
      stop[Symbol.dispose]!();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should call every subscriber on every emission, and report a throwing one with reportError", () => {
      const report = vi.fn<(error: unknown) => void>();
      const failure = new Error("failure");

      vi.stubGlobal("reportError", report);

      // NOTE: A browser has both, and its `window` can't be redefined.
      if (!browser) {
        vi.stubGlobal("window", {});
        vi.stubGlobal("document", {});
      }

      const clock = yuga.every("second");
      const second = vi.fn<() => void>();

      clock.subscribe(() => {
        throw failure;
      });
      clock.subscribe(second);
      vi.advanceTimersByTime(2000);

      expect(second).toHaveBeenCalledTimes(2);
      expect(report).toHaveBeenCalledTimes(2);
      expect(report).toHaveBeenNthCalledWith(1, failure);
      expect(vi.getTimerCount()).toBe(1);
    });

    it.skipIf(browser)(
      "should not use reportError without a window and a document (Deno ends the process)",
      () => {
        const report = vi.fn<(error: unknown) => void>();
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const failure = new Error("failure");

        vi.stubGlobal("reportError", report);
        vi.stubGlobal("window", undefined);
        vi.stubGlobal("document", undefined);

        yuga.every("second").subscribe(() => {
          throw failure;
        });

        expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
        expect(report).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledExactlyOnceWith(failure);
      }
    );

    it("should fall back to console.error without reportError, and never rethrow", async () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      const queue = vi.fn<(task: () => void) => void>();
      const failure = new Error("failure");

      vi.stubGlobal("reportError", undefined);
      vi.stubGlobal("queueMicrotask", queue);

      const clock = yuga.every("second");
      const second = vi.fn<() => void>();

      clock.subscribe(() => {
        throw failure;
      });
      clock.subscribe(second);

      expect(() => vi.advanceTimersByTime(1000)).not.toThrow();

      await Promise.resolve();

      expect(second).toHaveBeenCalledOnce();
      expect(error).toHaveBeenCalledExactlyOnceWith(failure);
      expect(queue).not.toHaveBeenCalled();
    });

    it("should have unsubscribe, the same function as the stop", () => {
      const clock = yuga.every("second");
      const stop = clock.subscribe(() => {});

      expect(stop.unsubscribe).toBe(stop);

      stop.unsubscribe();
      expect(vi.getTimerCount()).toBe(0);
      stop.unsubscribe();
      expect(vi.getTimerCount()).toBe(0);
      expect(clock.subscribe(() => {}).unsubscribe).toBeTypeOf("function");
    });

    it("should have unsubscribe on the stop of an ended source too", () => {
      const controller = new AbortController();

      controller.abort();

      const stop = yuga.every("second", { signal: controller.signal }).subscribe(() => {});

      expect(stop.unsubscribe).toBe(stop);
    });

    it("should emit once on subscribe with immediate, and update current", () => {
      at("2024-05-15T10:20:30.500Z");

      const clock = yuga.every("minute", { zone: "UTC", immediate: true });
      const times: string[] = [];

      at("2024-05-15T10:20:40.000Z");
      clock.subscribe((now) => times.push(now.toISOString()));

      expect(times).toEqual(["2024-05-15T10:20:40.000Z"]);
      expect(clock.current.toISOString()).toBe("2024-05-15T10:20:40.000Z");
      vi.advanceTimersByTime(20_000);
      expect(times).toEqual(["2024-05-15T10:20:40.000Z", "2024-05-15T10:21:00.000Z"]);
    });
  });

  describe("current", () => {
    it("should be the time the source was made, then the same instance until the next emission", () => {
      at("2024-05-15T10:20:30.500Z");

      const clock = yuga.every("minute", { zone: "UTC" });
      const made = clock.current;

      expect(made.toISOString()).toBe("2024-05-15T10:20:30.500Z");

      vi.advanceTimersByTime(10_000);

      const seen: yuga.Yuga[] = [];

      clock.subscribe((now) => seen.push(now));
      expect(clock.current).toBe(made);
      vi.advanceTimersByTime(19_499);
      expect(clock.current).toBe(made);
      vi.advanceTimersByTime(1);
      expect(clock.current).toBe(seen[0]);
      expect(clock.current).toBe(clock.current);
      expect(clock.current).not.toBe(made);
    });
  });

  describe("async iteration", () => {
    it("should serve the last occurrence a busy loop hadn't read before the end", async () => {
      at("2024-05-14T12:00:00Z");

      const seen: string[] = [];
      const loop = (async () => {
        for await (const occurrence of daily(3).observe()) {
          seen.push(occurrence.format("DD"));

          // Busy through the third occurrence, which is also the last: the end follows it at once.
          if (seen.length === 2) await new Promise((resolve) => setTimeout(resolve, 36 * 3600_000));
        }
      })();

      await vi.advanceTimersByTimeAsync(4 * 24 * 3600_000);
      await loop;

      expect(seen).toEqual(["15", "16", "17"]);
    });

    it("should iterate the emissions, and unsubscribe on break", async () => {
      at("2024-05-15T10:20:30.500Z");

      const clock = yuga.every("second", { zone: "UTC" });
      const seen: string[] = [];
      const loop = (async () => {
        for await (const now of clock) {
          seen.push(now.format("ss"));

          if (seen.length === 2) break;
        }
      })();

      await vi.advanceTimersByTimeAsync(500);
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(1000);
      await loop;

      expect(seen).toEqual(["31", "32"]);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should give the latest value only, without a queue", async () => {
      at("2024-05-15T10:20:30.000Z");

      const iterator = yuga.every("second", { zone: "UTC" })[Symbol.asyncIterator]();

      await vi.advanceTimersByTimeAsync(3000);

      const first = await iterator.next();

      expect(first.done).toBe(false);
      expect((<yuga.Yuga>first.value).format("ss")).toBe("33");

      const waiting = iterator.next();

      await vi.advanceTimersByTimeAsync(1000);
      expect((<yuga.Yuga>(await waiting).value).format("ss")).toBe("34");
      expect(iterator[Symbol.asyncIterator]()).toBe(iterator);
    });

    it("should end with return(), also while waiting", async () => {
      const iterator = yuga.every("second")[Symbol.asyncIterator]();
      const waiting = iterator.next();

      expect(await iterator.return!()).toEqual({
        done: true,
        value: undefined,
      });
      expect(await waiting).toEqual({ done: true, value: undefined });
      expect(await iterator.next()).toEqual({ done: true, value: undefined });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should settle two pending next() calls in order, one per emission", async () => {
      at("2024-05-15T10:20:30.000Z");

      const iterator = yuga.every("second", { zone: "UTC" })[Symbol.asyncIterator]();
      const [a, b] = [iterator.next(), iterator.next()];

      await vi.advanceTimersByTimeAsync(1000);
      expect((<yuga.Yuga>(await a).value).format("ss")).toBe("31");
      await vi.advanceTimersByTimeAsync(1000);
      expect((<yuga.Yuga>(await b).value).format("ss")).toBe("32");
      await iterator.return!();
    });

    it("should resolve every pending next() as done after return()", async () => {
      const iterator = yuga.every("second")[Symbol.asyncIterator]();
      const pending = [iterator.next(), iterator.next(), iterator.next()];

      await iterator.return!();

      expect(await Promise.all(pending)).toEqual(
        Array.from({ length: 3 }, () => ({ done: true, value: undefined }))
      );
    });

    it("should not give a value kept before return() afterwards", async () => {
      const iterator = yuga.every("second")[Symbol.asyncIterator]();

      await vi.advanceTimersByTimeAsync(1000);
      await iterator.return!();

      expect(await iterator.next()).toEqual({ done: true, value: undefined });
    });

    it("should start with the immediate value", async () => {
      at("2024-05-15T10:20:30.000Z");

      const clock = yuga.every("second", { zone: "UTC", immediate: true });
      const iterator = clock[Symbol.asyncIterator]();

      expect((<yuga.Yuga>(await iterator.next()).value).format("ss")).toBe("30");
      await iterator.return!();
    });
  });

  describe("current while nothing subscribes", () => {
    it("should catch up when a boundary passed since the last subscriber left", async () => {
      at("2024-05-15T10:00:00Z");

      const clock = yuga.every("day", { zone: "UTC" });
      const stop = clock.subscribe(() => {});

      stop();
      await vi.advanceTimersByTimeAsync(2 * 24 * 3600_000);
      expect(clock.current.format("YYYY-MM-DD")).toBe("2024-05-15");

      const next = vi.fn<() => void>();
      const again = clock.subscribe(next);

      expect(clock.current.format("YYYY-MM-DD")).toBe("2024-05-17");
      expect(next).not.toHaveBeenCalled();
      again();
    });

    it("should keep current when no boundary passed", async () => {
      at("2024-05-15T10:00:00Z");

      const clock = yuga.every("day", { zone: "UTC" });
      const made = clock.current;

      clock.subscribe(() => {})();
      await vi.advanceTimersByTimeAsync(3600_000);
      clock.subscribe(() => {})();

      expect(clock.current).toBe(made);
    });

    it("should give the immediate value to the new subscriber only, current to all", () => {
      at("2024-05-15T10:20:00Z");

      const clock = yuga.every("minute", { zone: "UTC", immediate: true });
      const first: yuga.Yuga[] = [];
      const second: yuga.Yuga[] = [];

      clock.subscribe((now) => first.push(now));
      vi.advanceTimersByTime(15_000);
      clock.subscribe((now) => second.push(now));

      expect(first).toHaveLength(1);
      expect(second).toHaveLength(1);
      expect(second[0]).toBe(clock.current);
    });

    it("should not resolve a pending once() early when another subscribes with immediate", async () => {
      at("2024-05-15T10:20:00Z");

      const clock = yuga.every("minute", { zone: "UTC", immediate: true });
      const settled = vi.fn<(value: yuga.Yuga | null) => void>();
      const pending = clock.once().then(settled);

      vi.advanceTimersByTime(15_000);
      clock.subscribe(() => {});
      await Promise.resolve();

      expect(settled).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(45_000);
      await pending;

      expect(settled.mock.calls[0]?.[0]?.toISOString()).toBe("2024-05-15T10:21:00.000Z");
    });
  });

  describe("immediate on a source that ends at once", () => {
    it.each([
      ["an unknown zone", () => yuga.every("minute", { zone: "Nowhere/Land", immediate: true })],
      ["an unknown unit", () => yuga.every(<never>"fortnight", { zone: "UTC", immediate: true })],
    ])("should complete without emitting for %s", (_, make) => {
      const next = vi.fn<() => void>();
      const complete = vi.fn<() => void>();

      make().subscribe({ next, complete });

      expect(next).not.toHaveBeenCalled();
      expect(complete).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("a runtime without Symbol.dispose", () => {
    it("should still stop without the disposable method", async () => {
      const { dispose: _, ...rest } = Object.getOwnPropertyDescriptors(Symbol);
      const real = Symbol;
      const stub = Object.defineProperties((description?: string) => real(description), rest);

      vi.stubGlobal("Symbol", stub);

      const fresh = await load("observable");
      const stop = fresh.every("second").subscribe(() => {});

      expect(stop[Symbol.dispose]).toBeUndefined();
      stop();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("subscribing to an ended source", () => {
    it("should accept a plain function without calling anything", () => {
      const next = vi.fn<() => void>();

      yuga.every("second", { signal: AbortSignal.abort() }).subscribe(next)();

      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("the observable key", () => {
    it("should answer to @@observable with the source itself", () => {
      const clock = yuga.every("second");
      const key = <(this: unknown) => unknown>(
        (<Record<string, unknown>>(<unknown>clock))["@@observable"]
      );

      expect(key.call(clock)).toBe(clock);
    });

    it("should work for a library that calls the key and subscribes with an observer", () => {
      const clock = yuga.every("second");
      const received: number[] = [];
      const source = <{ subscribe(observer: { next(value: yuga.Yuga): void }): () => void }>(
        (<Record<string, () => unknown>>(<unknown>clock))["@@observable"]!()
      );

      const stop = source.subscribe({
        next: (now) => received.push(now.valueOf()),
      });

      vi.advanceTimersByTime(2000);
      stop();
      vi.advanceTimersByTime(2000);

      expect(received).toHaveLength(2);
    });

    it("should answer to @@observable only when Symbol.observable is absent", async () => {
      expect((Symbol as unknown as { observable?: unknown }).observable).toBeUndefined();

      const fresh = await load("observable");
      const clock = <Record<string, () => unknown>>(<unknown>fresh.every("second"));

      expect(clock["@@observable"]!()).toBe(clock);
      expect(Object.getOwnPropertySymbols(clock)).toEqual([Symbol.asyncIterator]);
    });

    it("should read Symbol.observable as the source is made, not as the module loads", async () => {
      const fresh = await load("observable");
      const symbol = Symbol("observable");

      Object.defineProperty(Symbol, "observable", { value: symbol, configurable: true });

      try {
        const clock = fresh.every("second");

        expect((<Record<symbol, () => unknown>>(<unknown>clock))[symbol]!()).toBe(clock);
      } finally {
        delete (Symbol as unknown as { observable?: unknown }).observable;
      }
    });

    // NOTE: A browser doesn't load the module again (`vi.resetModules` only clears Node's), so it
    // keeps the keys it read first.
    it.skipIf(browser)(
      "should answer to both the real symbol and @@observable when it is present",
      async () => {
        const symbol = Symbol("observable");

        Object.defineProperty(Symbol, "observable", {
          value: symbol,
          configurable: true,
        });

        try {
          const fresh = await load("observable");
          const clock = fresh.every("second");
          const keyed = <Record<string | symbol, () => unknown>>(<unknown>clock);

          expect(keyed[symbol]!()).toBe(clock);
          expect(keyed["@@observable"]!()).toBe(clock);
        } finally {
          delete (Symbol as unknown as { observable?: unknown }).observable;
        }
      }
    );
  });

  describe("once()", () => {
    it("should resolve at the boundary and release the timer", async () => {
      at("2024-05-15T10:20:30.500Z");

      const clock = yuga.every("minute", { zone: "UTC" });
      const promise = clock.once();

      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(29_500);

      const now = await promise;

      expect(now!.toISOString()).toBe("2024-05-15T10:21:00.000Z");
      expect(clock.current).toBe(now);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should count as a subscriber while pending", async () => {
      const clock = yuga.every("second");
      const stop = clock.subscribe(() => {});
      const promise = clock.once();

      stop();
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(1000);
      expect(await promise).not.toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should resolve to null, without a timer, on an aborted source", async () => {
      const controller = new AbortController();
      const clock = yuga.every("second", { signal: controller.signal });
      const promise = clock.once();

      controller.abort();

      expect(await promise).toBeNull();
      expect(await clock.once()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe("a source that ends during an emission", () => {
    it("should not call the subscribers after it completed, and end the loop", async () => {
      at("2024-05-15T10:00:00.500Z");

      const controller = new AbortController();
      const clock = yuga.every("second", {
        zone: "UTC",
        signal: controller.signal,
      });
      const calls: string[] = [];

      clock.subscribe({
        next: () => {
          calls.push("a next");
          controller.abort();
        },
        complete: () => calls.push("a complete"),
      });
      clock.subscribe({
        next: () => calls.push("b next"),
        complete: () => calls.push("b complete"),
      });

      const iterator = clock[Symbol.asyncIterator]();
      const pending = (async () => {
        const seen: string[] = [];

        for await (const now of { [Symbol.asyncIterator]: () => iterator }) {
          seen.push(now.toISOString());
        }

        return seen;
      })();

      vi.advanceTimersByTime(1000);

      expect(calls).toEqual(["a next", "a complete", "b complete"]);
      await expect(pending).resolves.toEqual([]);
      expect(await iterator.next()).toEqual({ done: true, value: undefined });
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should not complete a subscriber another one stopped while the source ended", () => {
      const controller = new AbortController();
      const clock = yuga.every("second", { zone: "UTC", signal: controller.signal });
      const complete = vi.fn<() => void>();
      const stops: (() => void)[] = [];

      clock.subscribe({ complete: () => stops[0]!() });
      stops.push(clock.subscribe({ complete }));
      controller.abort();

      expect(complete).not.toHaveBeenCalled();
    });

    it("should not call a subscriber another one stopped in the same emission", () => {
      at("2024-05-15T10:00:00.500Z");

      const clock = yuga.every("second", { zone: "UTC" });
      const second = vi.fn<() => void>();
      const stops: (() => void)[] = [];

      clock.subscribe(() => stops[0]!());
      stops.push(clock.subscribe(second));
      vi.advanceTimersByTime(1000);

      expect(second).not.toHaveBeenCalled();
    });
  });

  describe("signal", () => {
    it("should stop subscribers, end loops and resolve a pending once() when aborted", async () => {
      const controller = new AbortController();
      const clock = yuga.every("second", { signal: controller.signal });
      const next = vi.fn<() => void>();
      const complete = vi.fn<() => void>();
      const seen: string[] = [];
      const loop = (async () => {
        for await (const now of clock) seen.push(now.format("ss"));
      })();

      clock.subscribe({ next, complete });
      const promise = clock.once();

      await vi.advanceTimersByTimeAsync(1000);
      expect(next).toHaveBeenCalledTimes(1);
      expect(seen).toHaveLength(1);
      expect(await promise).not.toBeNull();

      const pending = clock.once();

      controller.abort();

      expect(await pending).toBeNull();
      await loop;
      expect(complete).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
      await vi.advanceTimersByTimeAsync(5000);
      expect(next).toHaveBeenCalledTimes(1);
      expect(seen).toHaveLength(1);
    });

    it("should remove the abort listener when the source ends on its own", async () => {
      at("2024-05-15T09:00:00.000Z");

      const controller = new AbortController();
      const remove = vi.spyOn(controller.signal, "removeEventListener");
      const complete = vi.fn<() => void>();

      daily(1).observe({ signal: controller.signal }).subscribe({ complete });
      expect(remove).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2 * 86400000);

      expect(complete).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledWith("abort", expect.any(Function));
    });

    it("should keep the listener while the source can be reused, and remove it on abort", () => {
      const controller = new AbortController();
      const remove = vi.spyOn(controller.signal, "removeEventListener");
      const clock = yuga.every("second", { signal: controller.signal });

      clock.subscribe(() => {})();
      expect(remove).not.toHaveBeenCalled();

      controller.abort();
      expect(remove).toHaveBeenCalledTimes(1);
    });

    it("should ignore a signal that is not one, as if none was given", () => {
      const bad = [new AbortController(), {}, { aborted: true }, "x", 1];

      for (const signal of bad) {
        const next = vi.fn<() => void>();
        const clock = yuga.every("second", <never>{ signal });
        const stop = clock.subscribe(next);

        vi.advanceTimersByTime(1000);
        expect(next).toHaveBeenCalledTimes(1);
        stop();

        const once = daily(5).observe(<never>{ signal });
        const stopOnce = once.subscribe(() => {});

        stopOnce();
      }
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should make a source that never emits for an already aborted signal", async () => {
      const clock = yuga.every("second", { signal: AbortSignal.abort() });
      const next = vi.fn<() => void>();
      const complete = vi.fn<() => void>();
      const stop = clock.subscribe({ next, complete });
      const seen: unknown[] = [];

      for await (const now of clock) seen.push(now);

      expect(complete).toHaveBeenCalledTimes(1);
      expect(seen).toEqual([]);
      expect(await clock.once()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
      stop();
      await vi.advanceTimersByTimeAsync(5000);
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe("rule.observe()", () => {
    it("should emit each future occurrence and complete when there are no more", async () => {
      at("2024-05-14T00:00:00.000Z");

      const source = daily(2).observe();
      const times: string[] = [];
      const complete = vi.fn<() => void>();

      expect(source.current).toBeNull();
      source.subscribe({
        next: (now) => times.push(now.toISOString()),
        complete,
      });
      expect(vi.getTimerCount()).toBe(1);

      await vi.advanceTimersByTimeAsync(34 * 3_600_000 - 1);
      expect(times).toEqual([]);
      await vi.advanceTimersByTimeAsync(1);
      expect(times).toEqual(["2024-05-15T10:00:00.000Z"]);
      expect(source.current).toBe(source.current);
      expect(source.current!.toISOString()).toBe("2024-05-15T10:00:00.000Z");
      expect(complete).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(24 * 3_600_000);
      expect(times).toEqual(["2024-05-15T10:00:00.000Z", "2024-05-16T10:00:00.000Z"]);
      expect(complete).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
      expect(source.current!.toISOString()).toBe("2024-05-16T10:00:00.000Z");
    });

    it("should end loops and resolve once() to null when the rule ends", async () => {
      at("2024-05-14T00:00:00.000Z");

      const source = daily(2).observe();
      const seen: string[] = [];
      const loop = (async () => {
        for await (const occurrence of source) seen.push(occurrence.format("DD HH:mm"));
      })();

      await vi.advanceTimersByTimeAsync(5 * 86_400_000);
      await loop;

      expect(seen).toEqual(["15 10:00", "16 10:00"]);
      expect(await source.once()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should resolve once() to the next occurrence, then null after the last", async () => {
      at("2024-05-15T09:00:00.000Z");

      const source = daily(1).observe();
      const first = source.once();

      await vi.advanceTimersByTimeAsync(3_600_000);
      expect((await first)!.toISOString()).toBe("2024-05-15T10:00:00.000Z");
      expect(await source.once()).toBeNull();
    });

    it("should complete at once for a rule with no future occurrences or an invalid one", async () => {
      at("2024-06-01T00:00:00.000Z");

      const complete = vi.fn<() => void>();

      daily(2).observe().subscribe({ complete });
      yuga.recurrence("not a rule").observe().subscribe({ complete });

      expect(complete).toHaveBeenCalledTimes(2);
      expect(await daily(2).observe().once()).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should re-arm an occurrence further than setTimeout's limit", async () => {
      at("2024-01-01T00:00:00.000Z");

      const timeout = vi.spyOn(globalThis, "setTimeout");
      const source = yuga
        .recurrence({ frequency: "yearly" }, yuga.tz("2025-01-01 00:00", "UTC"))
        .observe();
      const promise = source.once();

      expect(timeout.mock.calls[0]![1]).toBe(max);
      await vi.advanceTimersByTimeAsync(366 * 86_400_000);
      expect((await promise)!.toISOString()).toBe("2025-01-01T00:00:00.000Z");
    });

    it("should stop with its signal, an already aborted one never emits", async () => {
      at("2024-05-14T00:00:00.000Z");

      const controller = new AbortController();
      const source = daily(5).observe({ signal: controller.signal });
      const complete = vi.fn<() => void>();

      source.subscribe({ complete });
      controller.abort();
      expect(complete).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
      expect(await daily(5).observe({ signal: AbortSignal.abort() }).once()).toBeNull();
    });
  });

  describe("a rule nobody listened to", () => {
    it("should catch current up to the latest occurrence, not the first missed", async () => {
      at("2024-05-15T09:00:00Z");

      const rule = yuga.recurrence({ frequency: "daily" }, yuga.tz("2024-05-15 10:00", "UTC"));
      const source = rule.observe();

      source.subscribe(() => {})();
      await vi.advanceTimersByTimeAsync(5 * 24 * 3600_000);
      source.subscribe(() => {})();

      expect(source.current?.toISOString()).toBe("2024-05-19T10:00:00.000Z");
    });
  });

  describe("installing", () => {
    it("should add observe to rules when recurrence was plugged first", () => {
      expect(yuga.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it.skipIf(browser)("should add observe when recurrence is plugged after it", async () => {
      // NOTE: A browser doesn't load the modules again (`vi.resetModules` only clears Node's).
      const fresh = await load("observable", "recurrence");

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
      expect(fresh.isRecurrence(fresh.recurrence("FREQ=DAILY"))).toBe(true);
      expect(fresh.every("second")).toBeDefined();
    });

    it.skipIf(browser)("should add observe when another plugin comes in between", async () => {
      const fresh = await load("observable");

      // NOTE: While it waits for recurrence, `plug` still returns the factory to chain on.
      expect(fresh.plug(() => {})).toBe(fresh);
      expect("recurrence" in fresh).toBe(false);

      const { recurrence: plugin } = await import("@/plugin/recurrence/index.js");

      expect(fresh.plug(<yuga.Plugin<undefined>>plugin)).toBe(fresh);

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it.skipIf(browser)("should add observe when recurrence was plugged first", async () => {
      const fresh = await load("recurrence", "observable");

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it.skipIf(browser)("should work without recurrence, and leave rules to it", async () => {
      const fresh = await load("observable");

      expect("recurrence" in fresh).toBe(false);
      expect(Object.keys(fresh)).not.toContain("recurrence");
      expect(fresh.every("second").current.isValid()).toBe(true);
    });

    it.skipIf(browser)(
      "should leave rules without observe when the plugin isn't installed",
      async () => {
        const fresh = await load("recurrence");

        expect(
          (<{ observe?: unknown }>(<unknown>fresh.recurrence("FREQ=DAILY"))).observe
        ).toBeUndefined();
      }
    );
  });
});
