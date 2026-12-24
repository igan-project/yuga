import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";
import serves from "../serves/en.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "en",
  serves,
  duration: build({ n: { M: "{0}m" } }),
};
