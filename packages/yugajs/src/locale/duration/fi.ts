import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "fi",
  duration: build({
    s: { h: "{0} t", L: [", ", ", ", ", ", ", "] },
    n: {
      y: "{0}v",
      M: "{0}kk",
      w: "{0}vk",
      d: "{0}pv",
      h: "{0}t",
      m: "{0}min",
      s: "{0}s",
      S: "{0}ms",
      u: "{0}μs",
      n: "{0}ns",
    },
    l: { L: [" ja ", ", ", ", ", " ja "] },
  }),
};
