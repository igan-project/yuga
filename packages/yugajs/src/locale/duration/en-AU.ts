import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "en-AU",
  duration: build({
    s: {
      M: { other: "{0} mths", one: "{0} mth" },
      m: { other: "{0} mins", one: "{0} min" },
      s: { other: "{0} secs", one: "{0} sec" },
    },
    n: { M: "{0}m", s: "{0}s" },
  }),
};
