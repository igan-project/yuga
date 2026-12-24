import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "mr",
  duration: build({ s: { s: "{0} से" }, n: { s: "{0}से" } }),
};
