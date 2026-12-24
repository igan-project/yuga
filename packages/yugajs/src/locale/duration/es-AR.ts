import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-AR",
  duration: build({ n: { h: "{0}h", m: "{0}min", S: "{0}ms" } }),
};
