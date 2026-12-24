import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-ES",
  duration: build({
    n: {
      y: "{0}a",
      M: "{0}m",
      w: "{0}sem",
      d: "{0}d",
      h: "{0}h",
      m: "{0}min",
      s: "{0}s",
      S: "{0}ms",
    },
  }),
};
