import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ca",
  duration: build({
    n: { y: { other: "{0} anys", one: "{0} any" }, w: "{0} setm.", L: [" i ", ", ", ", ", " i "] },
  }),
};
