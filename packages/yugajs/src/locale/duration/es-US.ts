import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-US",
  duration: build({
    s: {
      y: { other: "{0} aa.", one: "{0} a" },
      M: { other: "{0} mm.", one: "{0} m" },
      w: { other: "{0} sems.", one: "{0} sem." },
      L: [" y ", ", ", ", ", " y "],
    },
    n: { w: { other: "{0}sems.", one: "{0}sem." }, h: "{0}h", m: "{0}min", s: "{0}s", S: "{0}ms" },
  }),
};
