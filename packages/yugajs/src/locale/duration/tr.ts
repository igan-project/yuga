import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "tr",
  duration: build({
    l: { y: "{0} yıl", M: "{0} ay", d: "{0} gün" },
    s: {
      y: "{0} yıl",
      M: "{0} ay",
      w: "{0} hf.",
      d: "{0} gün",
      h: "{0} sa.",
      m: "{0} dk.",
      s: "{0} sn.",
      S: "{0} msn",
      u: "{0} μsn",
      n: "{0} nsn",
    },
    n: { h: { other: "{0}s", one: "{0} sa" }, u: "{0} μsn", n: "{0} nsn" },
  }),
};
