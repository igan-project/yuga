import { type yuga } from "yugajs";
import { build } from "./_build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ s: { s: { other: "{0} secs", one: "{0} sec" } }, n: { M: "{0}m" } }),
};
