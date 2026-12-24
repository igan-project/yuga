import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "hi",
  duration: build({
    l: { n: "{0} नैनो सेकंड", L: [" और ", ", ", ", ", ", और "] },
    s: { u: "{0} μs", n: "{0} नैनो से॰" },
    n: {
      y: "{0} व",
      d: "{0} दि",
      h: "{0} घं",
      m: "{0} मि",
      s: "{0} से",
      u: "{0} μs",
      L: [" ", ", ", ", ", " "],
    },
  }),
};
