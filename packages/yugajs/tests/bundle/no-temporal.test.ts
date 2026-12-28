import { describe, expect, it } from "vitest";
import { addons, run } from "./helpers.js";

// NOTE: The docs' Requirements (yuga.igan.dev/start/install/): "Without [Temporal], importing works but creating an instance
// throws". `Temporal` is the app's to provide (a polyfill loaded before yugajs, or the engine's), so
// importing can't read it, and an instance whose value needs it throws a `ReferenceError`.
//
// NOTE: Not every instance needs it, the hot paths don't: `yuga()` and `yuga(0)` (the system's clock
// and an epoch) don't build a `Temporal.ZonedDateTime` until something asks for one (`$T`, `add`,
// a time zone). So `yuga()` itself doesn't throw, what follows does.

const entries = ["yugajs", "yugajs/addons", ...addons.map((name) => `yugajs/addons/${name}`)];

type Output = {
  imported: string[];
  failed: Record<string, string>;
  throws: Record<string, string>;
  works: Record<string, string | number | boolean>;
};

const execute = (): Output => <Output>run(`
    delete globalThis.Temporal;

    const imported = [];
    const failed = {};

    for (const entry of ${JSON.stringify(entries)}) {
      try {
        await import(entry);
        imported.push(entry);
      } catch (error) {
        failed[entry] = error.name + ": " + error.message;
      }
    }

    const { yuga } = await import("yugajs");
    const attempt = (name, run, results) => {
      try {
        results.works[name] = run();
      } catch (error) {
        results.throws[name] = error.name + ": " + error.message;
      }
    };
    const results = { imported, failed, throws: {}, works: {} };

    attempt("string", () => yuga("2024-05-15"), results);
    attempt("null", () => yuga(null).toJSON(), results);
    attempt("date", () => yuga(new Date(0)).$T, results);
    attempt("add", () => yuga().add(1, "day"), results);
    attempt("utc", () => yuga.utc("2024-05-15").valueOf(), results);
    const { chronology } = await import("yugajs/addons/chronology");
    attempt("calendar", () => yuga.with(chronology).utc("2024-05-15Z").chronology("hebrew").year(), results);
    attempt("calendarNow", () => typeof yuga.with(chronology)().valueOf(), results);
    const { recurrence } = await import("yugajs/addons/recurrence");
    attempt(
      "recurrence",
      () =>
        yuga
          .with(recurrence, chronology)
          .recurrence("DTSTART:20240101T090000Z\\nRRULE:FREQ=DAILY;COUNT=3")
          .all().length,
      results
    );
    const { iso } = await import("yugajs/addons/iso");
    attempt("iso", () => yuga.with(iso)("20240515T1020").year(), results);
    attempt("tz", () => yuga.tz(0, "Asia/Tokyo").format(), results);
    attempt("toTemporal", () => yuga().toTemporal(), results);
    attempt("now", () => typeof yuga().valueOf(), results);
    attempt("epoch", () => yuga(0).valueOf(), results);
    attempt("isYuga", () => yuga.isYuga(yuga()), results);
    console.log(JSON.stringify(results));
  `);

describe("Without Temporal", () => {
  // NOTE: One process for the three tests.
  let output: Output | undefined;
  const result = () => (output ??= execute());
  it("should import core and every addon", () => {
    const { imported, failed } = result();

    expect(entries).toHaveLength(2 + 44);
    expect(failed).toEqual({});
    expect(imported).toEqual(entries);
  });

  it("should throw where an instance needs Temporal", () => {
    const { throws } = result();
    const message = "ReferenceError: Temporal is not defined";

    expect(throws).toEqual({
      string: message,
      date: message,
      add: message,
      calendar: message,
      iso: message,
      tz: message,
      toTemporal: message,
    });
  });

  it("should keep working where it doesn't", () => {
    const { works } = result();

    expect(works).toEqual({
      now: "number",
      epoch: 0,
      isYuga: true,
      null: null,
      utc: Date.UTC(2024, 4, 15),
      calendarNow: "number",
      recurrence: 3,
    });
  });
});
