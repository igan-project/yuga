import { type yuga } from "yugajs";
import { build } from "../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({
    n: {
      w: "{0} t.",
      d: "{0} d.",
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      L: [" i ", ", ", ", ", " i "],
    },
  }),
};
