import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ms",
  duration: build({
    n: {
      y: "{0} thn",
      M: "{0} bln",
      w: "{0} mgu",
      d: "{0} h",
      h: "{0} j",
      m: "{0} min",
      s: "{0} s",
      S: "{0} ms",
      u: "{0} μs",
    },
  }),
};
