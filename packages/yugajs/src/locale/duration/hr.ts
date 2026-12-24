import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "hr",
  duration: build({ l: { L: [" i ", ", ", ", ", " i "] }, s: { L: [" i ", ", ", ", ", " i "] } }),
};
