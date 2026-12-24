import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";
import serves from "../serves/es-419.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-419",
  serves,
  duration: build({ n: { h: "{0}h", m: "{0}min", s: "{0}s", S: "{0}ms" } }),
};
