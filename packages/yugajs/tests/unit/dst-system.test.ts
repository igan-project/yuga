import type { yuga as Yuga } from "@/index.js";
import { afterEach, beforeEach, describe, vi } from "vitest";
import { defineDstSuite } from "./dst-checks.js";
import { read } from "../shared/valid.js";

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime. The same checks as `dst.test.ts`, through `Date`.

const { env } = (
  globalThis as typeof globalThis & { process: { env: Record<string, string | undefined> } }
).process;
const zone = env["TZ"];

/**
 * A yugajs of each test's own (with custom-parse-format and the diff and locales addons): it reads
 * the system's time zone once, on first use, so each test sets `TZ` before its module reads it.
 */
let yuga: Yuga.Factory<
  "bounds" | "customParseFormat" | "diff" | "format" | "locales" | "preciseDiff" | "setters"
>;

describe("DST in the system's time zone", () => {
  beforeEach(async () => {
    vi.resetModules();
    const { customParseFormat } = await import("@/addons/custom-parse-format/index.js");
    const { bounds } = await import("@/addons/bounds/index.js");
    const { diff } = await import("@/addons/diff/index.js");
    const { locales } = await import("@/addons/locales/index.js");
    const { preciseDiff } = await import("@/addons/precise-diff/index.js");
    const { format } = await import("@/addons/format/index.js");
    const { setters } = await import("@/addons/setters/index.js");
    const { weeks } = await import("@/addons/weeks/index.js");
    yuga = (await import("@/index.js")).yuga.with(
      bounds,
      customParseFormat,
      diff,
      format,
      locales,
      preciseDiff,
      setters,
      weeks
    );
  });

  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;
  });

  defineDstSuite(
    {
      of: (epoch) => read(yuga(epoch)),
      parse: (text, _zone, format) => read(format ? yuga(text, format) : yuga(text)),
      back: (instance) => instance.utc().local(),
    },
    (name) => {
      env["TZ"] = name;
    }
  );
});
