import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "en",
  serves: "hi-Latn",
  duration: build({ n: { M: "{0}m" } }),
};
