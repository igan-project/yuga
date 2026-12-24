import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "fr-LU",
  duration: build({ s: { M: "{0} m." }, n: { M: "{0}m.", w: "{0}sem.", u: "{0}μs" } }),
};
