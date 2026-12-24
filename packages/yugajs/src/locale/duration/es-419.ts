import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-419",
  duration: build({ n: { h: "{0}h", m: "{0}min", s: "{0}s", S: "{0}ms" } }),
};
