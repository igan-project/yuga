import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "tg",
  duration: build({
    l: {
      y: "{0} y",
      M: "{0} m",
      w: "{0} w",
      d: "{0} d",
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      S: "{0} ms",
      u: "{0} μs",
      n: "{0} ns",
      L: [" ва ", ", ", ", ", ", "],
    },
    s: {
      y: "{0} y",
      M: "{0} m",
      w: "{0} w",
      d: "{0} d",
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      S: "{0} ms",
      u: "{0} μs",
      n: "{0} ns",
      L: [" ва ", ", ", ", ", ", "],
    },
    n: {
      y: "{0} y",
      M: "{0} m",
      w: "{0} w",
      d: "{0} d",
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      S: "{0} ms",
      u: "{0} μs",
      n: "{0} ns",
      L: [" ", " ", " ", " "],
    },
  }),
};
