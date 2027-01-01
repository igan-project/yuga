import { defineAddon, type yuga, type Addon } from "yugajs";
import { pad } from "../../text.js";
import { zoneNames } from "yugajs/addons/zone-names";
import { format } from "yugajs/addons/format";
import { localeWeek, weekYear, yearStartOf } from "../../shared/week-year.js";

type Id = "advancedFormat" | "zoneNames" | "format" | "locales";

declare module "yugajs" {
  export namespace yuga {
    export interface AddonKinds<Ids extends string> {
      advancedFormat: { Requires: Id };
    }
  }
}

/**
 * Day.js's `advancedFormat` tokens that the core doesn't format (`Q` and `Do` are in the core, `w`,
 * `ww`, `W` and `WW` in `yugajs/addons/weeks`):
 *
 * - `X` Unix seconds, `x` Unix milliseconds.
 * - `k` `kk` the hour from 1 to 24.
 * - `wo` the ordinal week of the locale.
 * - `gggg` the year of the locale's week, `GGGG` the year of the ISO week. A date with its own
 *   periods (`yugajs/addons/periods`) prints theirs for `wo` and `gggg`.
 * - `z` the short time zone name, `zzz` the long one (always in `en-US`, the `zone-names` addon,
 *   which this installs).
 */
export const advancedFormat: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "advancedFormat",
  requires: [zoneNames, format],
  install({ yuga: factory }) {
    const { $ } = factory;

    $.formatToken("X", ({ $e }) => Math.floor($e / 1e3));
    $.formatToken("x", ({ $e }) => $e);
    $.formatToken("k", ({ hour }) => hour || 24);
    $.formatToken("kk", ({ hour }) => pad(hour || 24));
    // NOTE: Day.js-style locales wrap ordinals in brackets (`[20th]`), the same as `Do`.
    $.formatToken("wo", (instance, locale) =>
      String(
        locale.ordinal(
          factory.$.calendar.week?.(instance) ?? localeWeek(factory.$, instance, locale),
          "W"
        )
      ).replace(/^\[|]$/g, "")
    );
    // NOTE: The weeks of a date with its own are those of its year.
    $.formatToken("gggg", (instance, locale) =>
      $.calendar.week?.(instance) === undefined
        ? weekYear(instance, $.weekStart(locale), yearStartOf(locale))
        : instance.year
    );
    $.formatToken("GGGG", (instance) => weekYear(instance, 1, 4));
    // NOTE: The time zone's name in `en-US`, the same as Day.js (see `offsetName`).
    $.formatToken("z", (instance) => (<yuga.Yuga<"zoneNames">>instance).offsetName());
    $.formatToken("zzz", (instance) => (<yuga.Yuga<"zoneNames">>instance).offsetName("long"));
  },
});
