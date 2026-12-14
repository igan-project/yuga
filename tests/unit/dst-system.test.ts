import type { yuga as Yuga } from "@/index.js";
import { afterEach, beforeEach, describe, vi } from "vitest";
import { defineDstSuite } from "./dst-checks.js";

// NOTE: Node.js only, excluded from the browser project (see `vitest.config.ts`): browsers can't
// change their time zone at runtime. The same checks as `dst.test.ts`, through `Date`.

const { env } = (globalThis as unknown as { process: { env: Record<string, string | undefined> } })
  .process;
const zone = env["TZ"];

/**
 * A yugajs of each test's own (with custom-parse-format): its cached id of the system's time zone
 * starts empty, whatever time zone the test before it left. A stale id after a runtime change of
 * `TZ` reads a repeated wall clock at its later epoch (#264,
 * https://github.com/igan-project/yuga/issues/264), the checks of a test would then depend on the
 * order the tests run in (`--sequence.shuffle.tests`).
 */
let yuga: typeof Yuga;

describe("DST in the system's time zone", () => {
  beforeEach(async () => {
    vi.resetModules();
    ({ yuga } = await import("@/index.js"));
    yuga.extend((await import("@/extension/custom-parse-format/index.js")).customParseFormat);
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
