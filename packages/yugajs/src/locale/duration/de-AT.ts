import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "de-AT",
  duration: build({
    n: {
      y: "{0} J",
      M: "{0} M",
      w: "{0} W",
      d: "{0} T",
      m: "{0} Min.",
      s: "{0} Sek.",
      S: { other: "{0} ms", one: "{0}ms" },
      u: { other: "{0} μs", one: "{0}μs" },
      n: "{0} ns",
      L: [", ", ", ", ", ", " und "],
      h: "{0}h",
    },
    l: { L: [", ", ", ", ", ", " und "] },
  }),
};
