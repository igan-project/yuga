import type { yuga as Yuga } from "@/index.js";
import { afterEach, beforeEach, describe, vi } from "vitest";
import { defineDstSuite } from "./dst-checks.js";

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime. The same checks as `dst.test.ts`, through `Date`.

const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process;
const zone = env["TZ"];

/**
 * A yugajs of each test's own (with custom-parse-format): it reads the system's time zone once, on
 * first use, so each test sets `TZ` before its module reads it.
 */
let yuga: typeof Yuga;

describe("DST in the system's time zone", () => {
  beforeEach(async () => {
    vi.resetModules();
    const { customParseFormat } = await import("@/addons/custom-parse-format/index.js");
    yuga = (await import("@/index.js")).yuga.with(customParseFormat);
  });

  afterEach(() => {
    if (zone === undefined) delete env["TZ"];
    else env["TZ"] = zone;
  });

  defineDstSuite(
    {
      of: (epoch) => yuga(epoch),
      parse: (text, _zone, format) => (format ? yuga(text, format) : yuga(text)),
      back: (instance) => instance.utc().local(),
    },
    (name) => {
      env["TZ"] = name;
    }
  );
});
