// cspell:ignore hrs
import type { Duration as MomentDuration } from "moment";
import type { yuga as yugaType } from "yugajs";
import { durationFormat } from "yugajs/addons/duration-format";
import { describe, test } from "vitest";
import { compare, libraries } from "./libraries.js";
import { valid } from "../tests/shared/valid.js";

// NOTE: moment-duration-format is a CommonJS script without types, it adds `format` to the `moment`
// of `libraries` (the same instance, `moment` is CommonJS too).
// NOTE: `module.createRequire` is typed here, the project doesn't load Node.js's types.
const { createRequire } = (<
  {
    process: {
      getBuiltinModule(id: "node:module"): {
        createRequire(from: string): (id: string) => void;
      };
    };
  }
>globalThis).process.getBuiltinModule("node:module");

createRequire(import.meta.url)("moment-duration-format");

const { yuga: base, moment } = libraries;

const yuga = valid(base.with(durationFormat));

/**
 * The method moment-duration-format adds to Moment.js's durations.
 */
type Formatted = MomentDuration & {
  format(...args: (string | number | yugaType.DurationFormatSettings)[]): string;
};

// NOTE: Each is a template formatted again and again, a duration of a few hours or days.
describe("Duration format (templates)", () => {
  const ms = 3_661_000 * 3.5;
  const yugaDuration = yuga.duration(ms);
  const momentDuration = <Formatted>moment.duration(ms);

  test(
    "format a template",
    compare({
      yugajs: () => yugaDuration.format("h [hrs], m [min]"),
      "moment-duration-format": () => momentDuration.format("h [hrs], m [min]"),
    })
  );

  test(
    "format padded time",
    compare({
      yugajs: () => yugaDuration.format("hh:mm:ss"),
      "moment-duration-format": () => momentDuration.format("hh:mm:ss"),
    })
  );

  test(
    "format with a precision",
    compare({
      yugajs: () => yugaDuration.format("h [hrs]", 2),
      "moment-duration-format": () => momentDuration.format("h [hrs]", 2),
    })
  );

  test(
    "format with settings",
    compare({
      yugajs: () =>
        yugaDuration.format("d [days] h [hrs] m [min]", { trim: "both", largest: 2, minValue: 1 }),
      "moment-duration-format": () =>
        momentDuration.format("d [days] h [hrs] m [min]", {
          trim: "both",
          largest: 2,
          minValue: 1,
        }),
    })
  );

  test(
    "format without a template",
    compare({
      yugajs: () => yugaDuration.format(),
      "moment-duration-format": () => momentDuration.format(),
    })
  );

  test(
    "format in another locale",
    compare({
      yugajs: () => yugaDuration.format("h __, m __", 0, { userLocale: "de-DE" }),
      "moment-duration-format": () =>
        momentDuration.format("h __, m __", 0, { userLocale: "de-DE" }),
    })
  );
});
