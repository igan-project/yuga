import { type yuga } from "yugajs";
import { build } from "../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ s: { M: "{0} m.", m: "{0} min", S: "{0} ms" }, n: { u: "{0}μs" } }),
};
