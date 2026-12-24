import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "hy",
  duration: build({ n: { M: "{0}ա", h: "{0}ժ", m: "{0}ր" } }),
};
