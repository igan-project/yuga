import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ur",
  duration: build({
    l: { L: ["، ", ", ", ", ", "، اور "] },
    s: { L: [" اور ", "، ", "، ", "، اور "] },
    n: { L: [" اور ", "، ", "، ", "، اور "] },
  }),
};
