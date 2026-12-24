import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "gu",
  duration: build({ n: { h: "{0} ક", m: "{0} મિ" } }),
};
