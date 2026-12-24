import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "pl",
  duration: build({
    n: {
      w: "{0} t.",
      d: "{0} d.",
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      L: [" i ", ", ", ", ", " i "],
    },
    s: { d: { one: "{0} dzień", few: "{0} dni", many: "{0} dni", other: "{0} dnia" } },
    l: { d: { one: "{0} dzień", few: "{0} dni", many: "{0} dni", other: "{0} dnia" } },
  }),
};
