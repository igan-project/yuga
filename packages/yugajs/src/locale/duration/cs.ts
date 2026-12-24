import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "cs",
  duration: build({
    s: { h: "{0} h", m: "{0} min", s: "{0} s" },
    n: { h: "{0} h", m: "{0} m", s: "{0} s" },
  }),
};
