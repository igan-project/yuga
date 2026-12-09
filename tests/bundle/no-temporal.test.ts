import { describe, expect, it } from "vitest";
import { extensions, plugins, run } from "./helpers.js";

// NOTE: The docs' Requirements (yuga.igan.dev/start/install/): "Without [Temporal], importing works but creating an instance
// throws". `Temporal` is the app's to provide (a polyfill loaded before yugajs, or the engine's), so
// importing can't read it, and an instance whose value needs it throws a `ReferenceError`.
//
// NOTE: Not every instance needs it, the hot paths don't: `yuga()` and `yuga(0)` (the system's clock
// and an epoch) don't build a `Temporal.ZonedDateTime` until something asks for one (`$T`, `add`,
// `utc()`, a time zone, parsing a string). So `yuga()` itself doesn't throw, what follows does.

const entries = [
  "yugajs",
  "yugajs/extension",
  "yugajs/plugin",
  ...extensions.map((name) => `yugajs/extension/${name}`),
  ...plugins.map((name) => `yugajs/plugin/${name}`),
];

type Output = {
  imported: string[];
  failed: Record<string, string>;
  throws: Record<string, string>;
  works: Record<string, unknown>;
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
    attempt("null", () => yuga(null), results);
    attempt("date", () => yuga(new Date(0)).$T, results);
    attempt("add", () => yuga().add(1, "day"), results);
    attempt("utc", () => yuga.utc("2024-05-15"), results);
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
  it("should import core, every extension and every plugin", () => {
    const { imported, failed } = result();

    expect(entries).toHaveLength(3 + 23 + 3);
    expect(failed).toEqual({});
    expect(imported).toEqual(entries);
  });

  it("should throw where an instance needs Temporal", () => {
    const { throws } = result();
    const message = "ReferenceError: Temporal is not defined";

    expect(throws).toEqual({
      string: message,
      null: message,
      date: message,
      add: message,
      utc: message,
      tz: message,
      toTemporal: message,
    });
  });

  it("should keep working where it doesn't", () => {
    const { works } = result();

    expect(works).toEqual({ now: "number", epoch: 0, isYuga: true });
  });
});
