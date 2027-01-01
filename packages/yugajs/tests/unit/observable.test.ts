import { setters } from "@/addons/setters/index.js";
import { yuga as base, defineAddon, yuga as root, type yuga as yugaType } from "@/index.js";
import { observable } from "@/addons/observable/index.js";
import { isBetween } from "@/addons/is-between/index.js";
import { recurrence } from "@/addons/recurrence/index.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { interval } from "@/addons/interval/index.js";
import { read, valid } from "../shared/valid.js";

const yuga = valid(base.with(recurrence, observable, setters));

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
const collect = (source: base.Source<base.Yuga<"format" | "locales">>) => {
  const times: string[] = [];
  const stop = source.subscribe((now) => times.push(now.toISOString()));

  return { times, stop };
};

/**
 * A factory with the addons installed in the order given.
 */
const load = (...order: ("observable" | "recurrence")[]) =>
  <yugaType.Factory<"recurrence" | "observable">>(
    order.reduce((factory, name) => valid(factory.with(addons[name])), base)
  );

const addons = { observable, recurrence };

/**
 * Runs a source for `span` milliseconds and returns what it emitted, with the delays of the timers
 * it set.
 */
const run = (source: () => base.Source<base.Yuga<"format" | "locales">>, span: number) => {
  const timers = vi.spyOn(globalThis, "setTimeout");
  const emitted: number[] = [];
  // NOTE: A timer that spins would run out of memory, so it stops after a thousand.
  const stop = source().subscribe((now) => {
    if (emitted.push(now.valueOf()) === 1000) stop();
  });

  vi.advanceTimersByTime(span);
  stop();

  const delays = timers.mock.calls.map(([, delay]) => delay ?? 0);

  timers.mockRestore();

  return { emitted, delays };
};

describe("yuga.every and rule.observe across transitions", () => {
  describe("observable", () => {
    it("should end a source whose next boundary is past the range of dates", () => {
      vi.setSystemTime(8.64e15 - 1000);

      const complete = vi.fn<() => void>();

      yuga.every("year", { zone: "UTC" }).subscribe({ complete });

      expect(complete).toHaveBeenCalledOnce();
      expect(vi.getTimerCount()).toBe(0);
    });

    it("should not repeat the hour of Lord Howe's 30 minutes fall back", () => {
      at("2025-04-05T14:00:00.000Z");

      const { emitted, delays } = run(
        () => yuga.every("hour", { zone: "Australia/Lord_Howe" }),
        3 * 3_600_000
      );

      expect(emitted.map((time) => new Date(time).toISOString())).toEqual([
        "2025-04-05T15:30:00.000Z",
        "2025-04-05T16:30:00.000Z",
      ]);
      expect(delays.filter((delay) => delay <= 0)).toEqual([]);
    });

    // NOTE: Goose Bay fell back from 00:01 to 23:01: in that hour the date is the day before, whose
    // end already passed.
    it.each(["day", "week", "month"] as const)(
      "should wait for the next %s after a fall back over midnight",
      (unit) => {
        at("2009-11-01T03:30:00.000Z");

        const next = { day: "2009-11-02", week: "2009-11-08", month: "2009-12-01" };
        const { emitted, delays } = run(
          () => yuga.every(unit, { zone: "America/Goose_Bay" }),
          40 * 86_400_000
        );

        expect(emitted[0]).toBe(yuga.tz(next[unit], "America/Goose_Bay").valueOf());
        expect(delays.filter((delay) => delay <= 0)).toEqual([]);
      }
    );

    it.each([
      ["Australia/Lord_Howe", "2025-04-05T15:00:00.000Z"],
      ["Australia/Lord_Howe", "2025-10-04T15:30:00.000Z"],
      ["America/New_York", "2025-03-09T07:00:00.000Z"],
      ["America/New_York", "2025-11-02T06:00:00.000Z"],
      ["Europe/London", "2025-03-30T01:00:00.000Z"],
      ["Europe/London", "2025-10-26T01:00:00.000Z"],
      // NOTE: From +05:30 to +05:45, a quarter of an hour.
      ["Asia/Kathmandu", "1985-12-31T18:30:00.000Z"],
      // NOTE: From -00:44:30, seconds in the offset.
      ["Africa/Monrovia", "1972-01-07T00:44:30.000Z"],
      // NOTE: From local mean time, -07:28:24.
      ["America/Creston", "1883-11-18T19:00:00.000Z"],
      ["America/Creston", "1944-01-01T06:01:00.000Z"],
      ["America/Goose_Bay", "2009-11-01T03:01:00.000Z"],
      // NOTE: A day with no midnight and one with two.
      ["America/Havana", "2025-03-09T05:00:00.000Z"],
      ["America/Havana", "2025-11-02T05:00:00.000Z"],
      // NOTE: A day skipped whole.
      ["Pacific/Apia", "2011-12-30T10:00:00.000Z"],
    ])("should emit every boundary of every unit once in %s around %s", (zone, transition) => {
      const hour = 3_600_000;
      const found = (
        [
          ["second", 90_000],
          ["minute", 3 * hour],
          ["hour", 30 * hour],
          ["day", 24 * 5 * hour],
          ["week", 24 * 30 * hour],
          ["month", 24 * 100 * hour],
          ["year", 24 * 800 * hour],
        ] as const
      ).flatMap(([unit, span]) =>
        // NOTE: From well before the transition, and from within the hour after it.
        [Date.parse(transition) - span / 3, Date.parse(transition) + 29 * 60_000].map((start) => {
          vi.setSystemTime(start);

          const { emitted, delays } = run(() => yuga.every(unit, { zone: <"UTC">zone }), span);
          const times = emitted.map((time) => yuga.tz(time, zone));
          // NOTE: A boundary is the start of its unit, and the next one comes right after its end.
          const wrong = times.filter(
            (time, i) =>
              time.startOf(unit).valueOf() !== time.valueOf() ||
              (i > 0 && times[i - 1]!.endOf(unit).valueOf() + 1 !== time.valueOf())
          );

          return {
            unit,
            silent: !emitted.length,
            wrong: wrong.map(String),
            spins: delays.filter((delay) => delay <= 0).length,
          };
        })
      );

      expect(found.filter((one) => one.silent || one.wrong.length || one.spins)).toEqual([]);
    });

    it.each([
      ["Australia/Lord_Howe", "2025-04-05T00:00:00.000Z"],
      ["Australia/Lord_Howe", "2025-10-04T00:00:00.000Z"],
      ["America/New_York", "2025-03-09T00:00:00.000Z"],
      ["America/New_York", "2025-11-02T00:00:00.000Z"],
      ["Asia/Kathmandu", "1985-12-31T00:00:00.000Z"],
      ["America/Goose_Bay", "2009-11-01T00:00:00.000Z"],
    ])("should observe each occurrence once in %s from %s", (zone, from) => {
      at(from);

      const rules = (["minutely", "hourly", "daily"] as const).map((frequency) =>
        yuga.recurrence({ frequency, count: 60 }, yuga.tz(Date.parse(from) + 1000, zone))
      );
      const found = rules.map((rule) => {
        vi.setSystemTime(new Date(from));

        const { emitted, delays } = run(() => rule.observe(), 70 * 86_400_000);

        return { emitted, spins: delays.filter((delay) => delay <= 0).length };
      });

      expect(found).toEqual(
        rules.map((rule) => ({ emitted: rule.all().map((time) => time.valueOf()), spins: 0 }))
      );
    });
  });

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

      const seen: base.Yuga<"format" | "locales">[] = [];

      yuga.every("minute", { zone: "Asia/Tokyo" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(29_500);

      expect(seen[0]!.format("YYYY-MM-DD HH:mm:ss Z")).toBe("2024-05-15 19:21:00 +09:00");
      expect(seen[0]!.localeName).toBe(yuga().localeName);
    });

    it("should follow the 23-hour day of a spring forward in Paris", () => {
      // NOTE: 00:30 on 2024-03-31, the day lasts until 22:00 UTC on the same date.
      at("2024-03-30T23:30:00.000Z");

      const seen: base.Yuga<"format" | "locales">[] = [];

      yuga.every("day", { zone: "Europe/Paris" }).subscribe((now) => seen.push(now));
      vi.advanceTimersByTime(22.5 * 3_600_000 - 1);
      expect(seen).toHaveLength(0);
      vi.advanceTimersByTime(1);

      expect(seen.map((now) => now.format("YYYY-MM-DD HH:mm"))).toEqual(["2024-04-01 00:00"]);
      expect(seen[0]!.toISOString()).toBe("2024-03-31T22:00:00.000Z");
    });

    it("should follow the 25-hour day of a fall back in Paris", () => {
      at("2024-10-26T21:30:00.000Z");

      const seen: base.Yuga<"format" | "locales">[] = [];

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

      const seen: base.Yuga<"format" | "locales">[] = [];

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

    it.each(["Nowhere/Land", ""])(
      "should have an invalid current in the unknown zone %j, as yuga.tz gives",
      (zone) => {
        const source = yuga.every("hour", { zone, immediate: true });
        const complete = vi.fn<() => void>();

        source.subscribe({ complete });

        expect([source.current.isValid(), yuga.tz(0, zone).isValid()]).toEqual([false, false]);
        expect(complete).toHaveBeenCalledOnce();
      }
    );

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
      const report = vi.fn<typeof reportError>();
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
        const report = vi.fn<typeof reportError>();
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

      const seen: base.Yuga<"format" | "locales">[] = [];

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
      expect((<base.Yuga<"format" | "locales">>first.value).format("ss")).toBe("33");

      const waiting = iterator.next();

      await vi.advanceTimersByTimeAsync(1000);
      expect((<base.Yuga<"format" | "locales">>(await waiting).value).format("ss")).toBe("34");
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
      expect((<base.Yuga<"format" | "locales">>(await a).value).format("ss")).toBe("31");
      await vi.advanceTimersByTimeAsync(1000);
      expect((<base.Yuga<"format" | "locales">>(await b).value).format("ss")).toBe("32");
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

      expect((<base.Yuga<"format" | "locales">>(await iterator.next()).value).format("ss")).toBe(
        "30"
      );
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
      const first: base.Yuga[] = [];
      const second: base.Yuga[] = [];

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
      const settled = vi.fn<(value: base.Yuga | null) => void>();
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
      const key = (<typeof clock & { "@@observable"(): typeof clock }>clock)["@@observable"];

      expect(key.call(clock)).toBe(clock);
    });

    it("should work for a library that calls the key and subscribes with an observer", () => {
      const clock = yuga.every("second");
      const received: number[] = [];
      const source = <{ subscribe(observer: { next(value: base.Yuga): void }): () => void }>(
        (<typeof clock & { "@@observable"(): typeof clock }>clock)["@@observable"]()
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
      expect(Symbol.observable).toBeUndefined();

      const fresh = await load("observable");
      const clock = fresh.every("second");
      const keyed = <typeof clock & { "@@observable"(): typeof clock }>clock;

      expect(keyed["@@observable"]()).toBe(clock);
      expect(Object.getOwnPropertySymbols(clock)).toEqual([Symbol.asyncIterator]);
    });

    it("should read Symbol.observable as the source is made, not as the module loads", async () => {
      const fresh = await load("observable");
      const symbol = Symbol("observable");

      Object.defineProperty(Symbol, "observable", { value: symbol, configurable: true });

      try {
        const clock = fresh.every("second");

        expect((<typeof clock & Record<typeof symbol, () => typeof clock>>clock)[symbol]()).toBe(
          clock
        );
      } finally {
        Reflect.deleteProperty(Symbol, "observable");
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
          const keyed = <typeof clock & Record<typeof symbol | "@@observable", () => typeof clock>>(
            clock
          );

          expect(keyed[symbol]()).toBe(clock);
          expect(keyed["@@observable"]()).toBe(clock);
        } finally {
          Reflect.deleteProperty(Symbol, "observable");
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

    it("should make a source that never emits for an already aborted signal", async () => {
      const clock = yuga.every("second", { signal: AbortSignal.abort() });
      const next = vi.fn<() => void>();
      const complete = vi.fn<() => void>();
      const stop = clock.subscribe({ next, complete });
      const seen = [];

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
    it("should add observe to rules when recurrence was installed first", () => {
      expect(yuga.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it("should add observe when recurrence is installed after it", () => {
      const fresh = valid(load("observable", "recurrence"));

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
      expect(fresh.isRecurrence(fresh.recurrence("FREQ=DAILY"))).toBe(true);
      expect(fresh.every("second")).toBeDefined();
    });

    it("should add observe when another addon comes in between", () => {
      const fresh = valid(load("observable").with(isBetween, recurrence));

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it("should add observe when recurrence was installed first, on the factory it builds", () => {
      const fresh = valid(load("recurrence", "observable"));

      expect(fresh.recurrence("FREQ=DAILY").observe).toBeTypeOf("function");
    });

    it("should add observe in derived factories, not in the factory before", () => {
      for (const order of <const>[
        ["observable", "recurrence"],
        ["recurrence", "observable"],
      ]) {
        const first = load(order[0]);
        const both = load(...order).tz.default("Asia/Tokyo");

        expect(valid(both.recurrence("FREQ=DAILY")).observe).toBeTypeOf("function");

        if (order[0] === "recurrence") {
          expect(first.recurrence("FREQ=DAILY")).not.toHaveProperty("observe");
        }
      }
    });

    it("should work without recurrence, and leave rules to it", () => {
      const fresh = load("observable");

      expect(fresh.recurrence).toBeUndefined();
      expect(Object.keys(fresh)).not.toContain("recurrence");
      expect(fresh.every("second").current.isValid()).toBe(true);
    });

    it("should not change the factory it was installed on", () => {
      expect("every" in base).toBe(false);
      expect(base.with(observable).every).toBeTypeOf("function");
    });
  });
});

describe("observable isolation between factories", () => {
  it("adds observe to the rules of its own factory only", () => {
    const earlier = valid(base.with(recurrence));
    const observed = valid(earlier.with(observable));
    const later = valid(base.with([recurrence, <never>undefined]));

    expect(typeof observed.recurrence("FREQ=DAILY").observe).toBe("function");
    expect("observe" in earlier.recurrence("FREQ=DAILY")).toBe(false);
    expect("observe" in later.recurrence("FREQ=DAILY")).toBe(false);
  });
});

const replacement = () => "replaced";

const loadFresh = async () => {
  vi.resetModules();

  const { yuga: fresh } = await import("@/index.js");
  const { observable: fresher } = await import("@/addons/observable/index.js");

  return valid(fresh.with(fresher));
};

describe("subscribe", () => {
  const stream = valid(root.with(observable, interval, setters));

  afterEach(() => {
    vi.restoreAllMocks();
    // cspell:words unstub
    vi.unstubAllGlobals();
  });

  type Call = [next: string, previous: string];

  /**
   * Subscribes to an instance and collects `[next, previous]` as ISO strings.
   */
  const watch = (day: ReturnType<typeof stream>, options?: { deep?: boolean }) => {
    const calls: Call[] = [];
    const stop = read(day).subscribe(
      (next, previous) => calls.push([next.toISOString(), previous.toISOString()]),
      options
    );

    return { calls, stop };
  };

  const utcDay = (factory = stream) => factory.utc("2024-05-15T10:00:00.000Z");

  /**
   * Loads fresh copies of the modules, so the observable key is read again.
   */
  const withMax = () =>
    valid(
      stream.with(
        defineAddon<undefined>({
          id: "withMax",
          install({ Class: yugaClass }) {
            Object.assign(yugaClass.prototype, {
              clamp(this: yugaType.Yuga, _min: yugaType.Yuga, upper: yugaType.Yuga) {
                return upper;
              },
            });
          },
        })
      )
    );

  type Clamp = { clamp(min: yugaType.Yuga, upper: yugaType.Yuga): yugaType.Yuga };

  describe("observable", () => {
    describe("what notifies", () => {
      it("should call the subscriber with (next, previous) for add, startOf and tz", () => {
        const day = utcDay();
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
        const day = utcDay();
        const { calls } = watch(day);
        const child = Object.create(day) as typeof day;
        const other = utcDay();

        expect(child.add(1, "day").toISOString()).toBe("2024-05-16T10:00:00.000Z");
        expect(
          (day.add as (this: typeof day, value: number, unit: yugaType.Unit) => typeof day)
            .call(other, 2, "day")
            .toISOString()
        ).toBe("2024-05-17T10:00:00.000Z");
        expect(calls).toEqual([]);
      });

      it("should pass the instances themselves, and the method still returns its result", () => {
        const day = utcDay();
        const received: yugaType.Yuga[][] = [];

        day.subscribe((...args) => received.push(args));

        const next = day.add(1, "day");

        expect(received).toHaveLength(1);
        expect(received[0]![0]).toBe(next);
        expect(received[0]![1]).toBe(day);
        expect(next.valueOf()).toBe(day.valueOf() + 864e5);
      });

      it("should not notify for getters and formatting", () => {
        const day = utcDay();
        const { calls } = watch(day);

        String(day.year);
        String(day.month);
        day.format("YYYY-MM-DD");
        day.valueOf();
        day.toISOString();
        day.isValid();
        day.isBefore(stream.utc("2025-01-01"));

        expect(calls).toEqual([]);
      });

      it("should notify for clone, which returns a new instance", () => {
        const day = utcDay();
        const { calls } = watch(day);

        day.clone();

        expect(calls).toEqual([["2024-05-15T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
      });

      it("should notify once for a method that calls others of the same instance", () => {
        const day = utcDay();
        const { calls } = watch(day);

        day.startOf("week");
        day.endOf("year");
        day.set("month", 2);

        expect(calls).toHaveLength(3);
      });

      it("should not notify an unsubscribed instance or its results", () => {
        const day = utcDay();
        const other = utcDay();
        const { calls } = watch(other);

        day.add(1, "day").startOf("month");
        day.tz("Asia/Tokyo");

        expect(calls).toEqual([]);
        expect(Object.getOwnPropertyNames(day).includes("add")).toBe(false);
      });

      it("should leave the results of a stopped or non-deep subscription without wrappers", () => {
        const day = utcDay();
        const stop = day.subscribe(() => {});

        stop();

        const stopped = day.add(1, "day").add(1, "day");
        const shallow = utcDay();

        shallow.subscribe(() => {});

        const derived = shallow.add(1, "day");

        expect(Object.getOwnPropertyNames(stopped).includes("add")).toBe(false);
        expect(Object.getOwnPropertyNames(derived).includes("add")).toBe(false);
        expect(Object.getOwnPropertyNames(derived.add(1, "day")).includes("add")).toBe(false);
      });

      it("should notify once when a subscriber calls a method of the previous instance", () => {
        const day = utcDay();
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
        const before = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(utcDay()), "add");

        watch(utcDay());

        expect(
          Object.getOwnPropertyDescriptor(Object.getPrototypeOf(utcDay()), "add")
        ).toStrictEqual(before);
      });
    });

    describe("deep", () => {
      it("should notify once for a chain without deep", () => {
        const day = utcDay();
        const { calls } = watch(day);

        day.add(1, "day").startOf("month");

        expect(calls).toEqual([["2024-05-16T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
      });

      it("should notify twice for a chain with deep", () => {
        const day = utcDay();
        const { calls } = watch(day, { deep: true });

        day.add(1, "day").startOf("month");

        expect(calls).toEqual([
          ["2024-05-16T10:00:00.000Z", "2024-05-15T10:00:00.000Z"],
          ["2024-05-01T00:00:00.000Z", "2024-05-16T10:00:00.000Z"],
        ]);
      });

      it("should remove a deep subscriber everywhere with one stop", () => {
        const day = utcDay();
        const { calls, stop } = watch(day, { deep: true });
        const next = day.add(1, "day");

        next.add(1, "day");
        stop();
        next.add(1, "day");
        day.add(1, "day");

        expect(calls).toHaveLength(2);
      });

      it("should only follow the deep subscribers down a chain", () => {
        const day = utcDay();
        const shallow = watch(day);
        const deep = watch(day, { deep: true });

        day.add(1, "day").add(1, "day");

        expect(shallow.calls).toHaveLength(1);
        expect(deep.calls).toHaveLength(2);
      });
    });

    describe("subscribers", () => {
      it("should call several subscribers in the order they subscribed", () => {
        const day = utcDay();
        const order: number[] = [];

        day.subscribe(() => order.push(1));
        day.subscribe(() => order.push(2));
        day.subscribe(() => order.push(3), { deep: true });

        day.add(1, "day");

        expect(order).toEqual([1, 2, 3]);
      });

      it("should call a subscriber before the method returns", () => {
        const day = utcDay();
        let called = false;

        day.subscribe(() => {
          called = true;
        });
        day.add(1, "day");

        expect(called).toBe(true);
      });

      it("should accept an observer object and ignore everything but next", () => {
        const day = utcDay();
        const next = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();
        const complete = vi.fn<() => void>();
        const error = vi.fn<(error: Error) => void>();

        day.subscribe({ next, complete, error } as never);
        day.subscribe({});
        day.subscribe(null as never);

        const result = day.add(1, "day");

        expect(next).toHaveBeenCalledExactlyOnceWith(result, day);
        expect(complete).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
      });

      it("should call the next of an observer with the observer as this", () => {
        const day = utcDay();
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
        const day = stream.utc("not a date");
        const received: yugaType.Yuga[] = [];

        day.subscribe((next) => received.push(next));

        const result = day.clone();

        expect(received).toHaveLength(1);
        expect(received[0]!.isValid()).toBe(false);
        expect(result.isValid()).toBe(false);
      });

      it("should notify for a method added by an addon installed after this one", () => {
        const factory = valid(
          stream.with(
            defineAddon<undefined>({
              id: "factory",
              install({ Class: yugaClass }) {
                Object.assign(yugaClass.prototype, {
                  nextWeekLater(this: yugaType.Yuga) {
                    return this.add(1, "week");
                  },
                });
              },
            })
          )
        );

        const day = utcDay(factory);
        const { calls } = watch(day);

        (<typeof day & { nextWeekLater(): yugaType.Yuga }>day).nextWeekLater();

        expect(calls).toEqual([["2024-05-22T10:00:00.000Z", "2024-05-15T10:00:00.000Z"]]);
      });
    });

    describe("a subscriber that throws", () => {
      it("should let the method return, call the others, and report the error with reportError", () => {
        const report = vi.fn<typeof reportError>();
        const failure = new Error("failure");

        vi.stubGlobal("reportError", report);

        // NOTE: A page has these, Node and Deno don't.
        if (!browser) {
          vi.stubGlobal("window", {});
          vi.stubGlobal("document", {});
        }

        const day = utcDay();
        const second = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();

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

        const day = utcDay();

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
        const report = vi.fn<typeof reportError>();
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const failure = new Error("failure");

        // NOTE: Deno has `reportError` and no `window`, where a reported error ends the process.
        vi.stubGlobal("reportError", report);

        const day = utcDay();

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
        const report = vi.fn<typeof reportError>();
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const failure = new Error("failure");

        vi.stubGlobal("reportError", has ? report : undefined);
        vi.stubGlobal("window", win);
        vi.stubGlobal("document", doc);

        const day = utcDay();

        day.subscribe(() => {
          throw failure;
        });

        expect(() => day.add(1, "day")).not.toThrow();
        expect(report.mock.calls).toEqual([]);
        expect(error).toHaveBeenCalledExactlyOnceWith(failure);
      });
    });

    describe("an observer without a function next", () => {
      it("should be ignored, without reporting an error", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const report = vi.fn<typeof reportError>();

        vi.stubGlobal("reportError", report);

        const day = utcDay();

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
        const day = utcDay();
        const later = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();
        const stops: (() => void)[] = [];

        day.subscribe(() => stops.forEach((stop) => stop()));
        stops.push(day.subscribe(later));
        day.add(1, "day");

        expect(later).not.toHaveBeenCalled();
      });

      it("should not follow a stopped deep subscriber onto the result", () => {
        const day = utcDay();
        const later = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();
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
        const day = utcDay();
        const added = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();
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
        const day = utcDay();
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
        const day = utcDay();
        const added = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();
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
        const factory = withMax();
        const day = utcDay(factory);
        const fn = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();

        day.subscribe(fn, { deep: true });

        const upper = Object.freeze(utcDay().add(1, "day"));

        expect(() => (<typeof day & Clamp>day).clamp(day, upper)).not.toThrow();
        expect(fn).toHaveBeenCalledTimes(1);
      });

      it("should notify once per call on a result that already has the subscription", () => {
        const day = utcDay(withMax());
        const upper = utcDay().add(1, "day");
        const fn = vi.fn<(...args: yugaType.Yuga<"observable">[]) => void>();

        day.subscribe(fn, { deep: true });

        for (let i = 0; i < 3; i++) (<typeof day & Clamp>day).clamp(day, upper);

        expect(fn).toHaveBeenCalledTimes(3);

        fn.mockClear();
        upper.add(1, "day");

        expect(fn).toHaveBeenCalledTimes(1);
      });
    });

    describe("a frozen instance", () => {
      it("should return a stop function that does nothing, and not break later subscriptions", () => {
        const day = Object.freeze(utcDay());
        const stop = day.subscribe(() => {});

        expect(() => stop()).not.toThrow();
        expect(stop.unsubscribe).toBe(stop);
        expect(() => day.add(1, "day")).not.toThrow();

        const sealed = Object.preventExtensions(utcDay());

        expect(() => sealed.subscribe(() => {})()).not.toThrow();

        const other = utcDay();
        const { calls } = watch(other);

        other.add(1, "day");

        expect(calls).toHaveLength(1);
      });
    });

    describe("internal calls", () => {
      it("should not notify when an interval reads the bounds of a subscribed instance", () => {
        const start = utcDay();
        const end = start.add(2, "day");
        const { calls } = watch(start);
        const watched = watch(end);
        const value = stream.interval(start, end);

        expect(value.isSame(stream.interval(start, end), "day")).toBe(true);
        expect(value.isSame(stream.interval(start.add(1, "day"), end), "day")).toBe(false);
        expect(calls).toHaveLength(1);
        expect(watched.calls).toHaveLength(0);
      });
    });

    describe("interval and the instances it is given", () => {
      it("should not notify when an interval is made of a duration or moved to another zone", () => {
        const day = utcDay();
        const { calls } = watch(day);

        expect(stream.interval({ start: day, duration: "P1D" }).end.toISOString()).toBe(
          "2024-05-16T10:00:00.000Z"
        );
        expect(stream.interval({ start: day, duration: "P1M2DT3H" }).isValid()).toBe(true);
        expect(stream.interval({ duration: "P1D", end: day }).isValid()).toBe(true);
        expect(calls).toHaveLength(0);

        const end = utcDay().add(1, "day");
        const stopped = watch(end);
        const value = stream.interval(day, end);

        value.tz("Asia/Tokyo");
        value.utc();
        value.local();
        value.locale("en");

        expect(calls).toHaveLength(0);
        expect(stopped.calls).toHaveLength(0);
      });

      it("should read the end through its own prototype", () => {
        const start = utcDay();
        const end = utcDay().add(1, "day").add(1, "hour");
        const proto = Object.create(Object.getPrototypeOf(end));
        const endOf = vi.fn<typeof end.endOf>(proto.endOf);

        proto.endOf = endOf;
        Object.setPrototypeOf(end, proto);

        expect(stream.interval(start, end).isSame(stream.interval(start, end), "day")).toBe(true);
        expect(endOf).toHaveBeenCalled();
      });
    });

    describe("stopping", () => {
      it("should have unsubscribe, the same function as the stop", () => {
        const day = utcDay();
        const { calls, stop } = watch(day);

        expect(stop.unsubscribe).toBe(stop);

        stop.unsubscribe();
        day.add(1, "day");

        expect(calls).toEqual([]);
      });

      it("should stop notifying, and do nothing when called twice", () => {
        const day = utcDay();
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

        const day = utcDay();
        const { calls, stop } = watch(day);

        expect(stop[Symbol.dispose]).toBeTypeOf("function");

        stop[Symbol.dispose]!();
        stop();
        day.add(1, "day");

        expect(calls).toEqual([]);
      });

      it("should unsubscribe at the end of a using block", () => {
        const day = utcDay();
        const calls: yugaType.Yuga[] = [];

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

        const day = utcDay();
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
        expect(Symbol.observable).toBeUndefined();

        const fresh = await loadFresh();
        const day = fresh.utc("2024-05-15");
        const prototype = Object.getPrototypeOf(day);

        expect(prototype["@@observable"]).toBeTypeOf("function");
        expect(day["@@observable" as keyof typeof day]).toBeTypeOf("function");
        expect((<typeof day & { "@@observable"(): typeof day }>day)["@@observable"]()).toBe(day);
      });

      // NOTE: A browser doesn't load the module again (`vi.resetModules` only clears Node's), so it
      // keeps the key it read first.
      it.skipIf(browser)(
        "should answer to both the real symbol and @@observable when it is present",
        async () => {
          const symbol = Symbol("observable");

          Object.defineProperty(Symbol, "observable", {
            value: symbol,
            configurable: true,
          });

          try {
            const fresh = await loadFresh();
            const day = fresh.utc("2024-05-15");
            const prototype = Object.getPrototypeOf(day);

            expect(prototype[symbol]).toBeTypeOf("function");
            expect(prototype["@@observable"]).toBeTypeOf("function");
            expect(prototype[symbol].call(day)).toBe(day);
            expect(prototype["@@observable"].call(day)).toBe(day);
          } finally {
            Reflect.deleteProperty(Symbol, "observable");
          }
        }
      );

      // NOTE: A polyfill loaded after this library but before RxJS: the symbol is read when the
      // addon is installed.
      it.skipIf(browser)(
        "should answer to a Symbol.observable defined after the module was imported",
        async () => {
          vi.resetModules();

          const { yuga: fresh } = await import("@/index.js");
          const { observable: fresher } = await import("@/addons/observable/index.js");
          const symbol = Symbol("observable");

          Object.defineProperty(Symbol, "observable", {
            value: symbol,
            configurable: true,
          });

          try {
            const day = fresh.with(fresher).utc("2024-05-15");
            const keyed = <typeof day & Record<typeof symbol, () => typeof day>>day;

            expect(keyed[symbol]()).toBe(day);
            expect(Object.getPrototypeOf(day)["@@observable"]).toBeTypeOf("function");
          } finally {
            Reflect.deleteProperty(Symbol, "observable");
          }
        }
      );

      it("should work as an observable source for a library that calls the key", async () => {
        const fresh = await loadFresh();
        const day = fresh.utc("2024-05-15");
        const received: string[] = [];
        // NOTE: What RxJS's `from` does: call the method under the key, then `subscribe` it with an
        // observer.
        const source = (<typeof day & { "@@observable"(): yugaType.Yuga<"observable"> }>day)[
          "@@observable"
        ]();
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
        const factory = valid(
          stream.with(
            defineAddon<undefined>({
              id: "factory",
              install({ Class: yugaClass }) {
                Object.assign(yugaClass.prototype, {
                  self(this: yugaType.Yuga) {
                    return this;
                  },
                  tag(this: yugaType.Yuga) {
                    return "tag";
                  },
                });
              },
            })
          )
        );

        const day = utcDay(factory);
        const received: yugaType.Yuga[] = [];

        day.subscribe((next) => received.push(next));

        // NOTE: Not an instance (a string, a number, a boolean, a date), and the same instance.
        (<typeof day & { self(): typeof day; tag(): string }>day).tag();
        (<typeof day & { self(): typeof day; tag(): string }>day).self();
        day.format();
        day.valueOf();
        day.isValid();
        day.toDate();

        expect(received).toEqual([]);

        day.add(1, "day");

        expect(received).toHaveLength(1);
      });

      it("should leave the methods the subscribe key and the constructor are, as they are", () => {
        const day = utcDay();
        const proto = Object.getPrototypeOf(day);

        day.subscribe(() => {});

        expect(day.constructor).toBe(proto.constructor);
        expect(day.subscribe).toBe(proto.subscribe);
      });

      it("should leave a value that isn't a method as it is", () => {
        const factory = valid(
          stream.with(
            defineAddon<undefined>({
              id: "factory",
              install({ Class: yugaClass }) {
                Object.defineProperties(yugaClass.prototype, {
                  answer: { value: 42, configurable: true, writable: true },
                  lazy: { get: () => "lazy", configurable: true },
                });
              },
            })
          )
        );

        const day = <ReturnType<typeof utcDay> & { answer: number; lazy: string }>utcDay(factory);

        day.subscribe(() => {});

        expect(day.answer).toBe(42);
        expect(day.lazy).toBe("lazy");
      });

      it("should let a subscribed instance have a method replaced and deleted", () => {
        const day = utcDay();

        day.subscribe(() => {});

        const proto = Object.getPrototypeOf(day);
        Object.assign(day, { add: replacement });

        expect(day.add).toBe(replacement);
        expect(day.add(1, "day")).toBe("replaced");

        delete (<{ add?: typeof day.add }>day).add;

        expect(day.add(1, "day").valueOf()).toBe(proto.add.call(day, 1, "day").valueOf());

        Object.defineProperty(day, "startOf", { value: () => "redefined" });

        expect(day.startOf("day")).toBe("redefined");
      });
    });
  });
});
