import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "id",
  duration: build({ n: { m: "{0} mnt", L: [", ", ", ", ", ", ", "] } }),
};
