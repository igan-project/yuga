import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "pt-PT",
  duration: build({
    s: { s: "{0} s" },
    n: { h: "{0} h", m: "{0} min", s: "{0} s", L: [" e ", ", ", ", ", " e "] },
  }),
};
