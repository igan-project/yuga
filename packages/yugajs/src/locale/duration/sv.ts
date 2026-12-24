import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "sv",
  duration: build({
    n: {
      y: "{0}å",
      M: "{0}m",
      w: "{0}v",
      d: "{0}d",
      h: "{0}h",
      m: "{0}m",
      s: "{0}s",
      S: "{0}ms",
      u: "{0}μs",
      n: "{0}ns",
    },
  }),
};
