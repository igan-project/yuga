import { describe, expect, it } from "vitest";
import { addons, run } from "./helpers.js";

// NOTE: The docs' Requirements (yuga.igan.dev/start/install/): "Without [Temporal], importing works but creating an instance
// throws". `Temporal` is the app's to provide (a polyfill loaded before yugajs, or the engine's), so
// importing can't read it, and an instance whose value needs it throws a `ReferenceError`.
//
const entries = ["yugajs", "yugajs/addons", ...addons.map((name) => `yugajs/addons/${name}`)];

type Output = {
  imported: string[];
  failed: Record<string, string>;
  throws: Record<string, string>;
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
        run();
      } catch (error) {
        results.throws[name] = error.name + ": " + error.message;
      }
    };
    const results = { imported, failed, throws: {} };

    attempt("string", () => yuga("2024-05-15"), results);
    attempt("date", () => yuga(new Date(0)).$T, results);
    attempt("add", () => yuga().add(1, "day"), results);
    const { chronology } = await import("yugajs/addons/chronology");
    attempt("calendar", () => yuga.with(chronology).utc("2024-05-15Z").chronology("hebrew").year(), results);
    const { recurrence } = await import("yugajs/addons/recurrence");
    attempt(
      "recurrence",
      () =>
        yuga
          .with(recurrence, chronology)
          .recurrence("DTSTART;TZID=Europe/Paris:20240101T090000\\nRRULE:FREQ=DAILY;COUNT=3")
          .all().length,
      results
    );
    const { iso } = await import("yugajs/addons/iso");
    attempt("iso", () => yuga.with(iso)("20240515T1020").year(), results);
    attempt("tz", () => yuga.tz(0, "Asia/Tokyo").format(), results);
    attempt("toTemporal", () => yuga().toTemporal(), results);
    console.log(JSON.stringify(results));
  `);

describe("Without Temporal", () => {
  // NOTE: One process for both tests.
  let output: Output | undefined;
  const result = () => (output ??= execute());
  it("should import core and every addon", () => {
    const { imported, failed } = result();

    expect(entries).toHaveLength(2 + 45);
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
      recurrence: message,
    });
  });
});
