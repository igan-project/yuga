import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "en-CA",
  duration: build({ s: { s: { other: "{0} secs", one: "{0} sec" } }, n: { M: "{0}m" } }),
};
