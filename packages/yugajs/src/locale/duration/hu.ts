import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "hu",
  duration: build({ n: { L: [" és ", ", ", ", ", " és "] } }),
};
