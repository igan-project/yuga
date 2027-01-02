import { defineAddon, type yuga, type Addon } from "yugajs";
import { pad } from "../../text.js";
import { format } from "yugajs/addons/format";

/**
 * The year of the Buddhist Era of an instance: its ISO year plus 543, the same in every calendar
 * (`yugajs/addons/chronology`).
 */
type Id = "buddhistEra" | "format" | "locales";

declare module "yugajs" {
  export namespace yuga {
    export interface AddonKinds<Ids extends string> {
      buddhistEra: { Requires: Id };
    }
  }
}

const year = ({ $ }: yuga.Factory<Id>, instance: yuga.Yuga): number =>
  $.isoWallOf(instance)[0]! + 543;

/**
 * Day.js's `buddhistEra` tokens, the year of the Buddhist Era (the year plus 543):
 *
 * - `BBBB` the year, at least 4 digits (`2567`).
 * - `BB` the last 2 digits of the year (`67`).
 *
 * NOTE: Day.js rewrites the template before formatting, here they are format tokens (the same
 * output, and brackets still escape them).
 */
export const buddhistEra: Addon<undefined, Id> = defineAddon<undefined, Id>({
  id: "buddhistEra",
  requires: [format],
  install({ yuga: factory }) {
    const { $ } = factory;

    $.formatToken("BBBB", (instance) => pad(year(factory, instance), 4));
    $.formatToken("BB", (instance) => String(year(factory, instance)).slice(-2).padStart(2, "0"));
  },
});
