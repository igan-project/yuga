import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ro",
  duration: build({ n: { w: "{0} săpt.", L: [", ", ", ", ", ", ", "] } }),
};
