import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "lo",
  duration: build({ n: { S: "{0} ມລວ" } }),
};
