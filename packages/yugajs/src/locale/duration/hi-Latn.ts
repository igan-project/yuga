import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "hi-Latn",
  duration: build({ s: { m: { other: "{0} mins", one: "{0} min" } }, n: { M: "{0}m" } }),
};
