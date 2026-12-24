import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "da-GL",
  duration: build({
    n: {
      M: "{0} m",
      w: "{0} u",
      d: "{0} d",
      h: "{0} t",
      m: "{0} m",
      s: "{0} s",
      S: "{0} ms",
      u: "{0}μs",
      n: "{0}ns",
      L: [" og ", ", ", ", ", " og "],
    },
  }),
};
