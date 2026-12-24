import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "it-CH",
  duration: build({
    n: {
      y: { other: "{0}anni", one: "{0}anno" },
      w: "{0}sett.",
      d: { other: "{0}gg", one: "{0}g" },
      h: "{0}h",
      m: "{0}min",
      s: "{0}s",
      S: "{0}ms",
    },
  }),
};
