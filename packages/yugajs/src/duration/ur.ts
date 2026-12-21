import { type yuga } from "yugajs";
import { build } from "./_build.js";

export default <yuga.DurationFormatPack>{
  duration: build({
    l: { L: ["، ", ", ", ", ", "، اور "] },
    s: { L: [" اور ", "، ", "، ", "، اور "] },
    n: { L: [" اور ", "، ", "، ", "، اور "] },
  }),
};
