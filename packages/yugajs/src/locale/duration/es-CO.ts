import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "es-CO",
  duration: build({
    n: {
      y: "{0} a.",
      M: { one: "{0} mes", other: "{0} meses" },
      w: { one: "{0} sem.", other: "{0} sems." },
      d: { one: "{0} día", other: "{0} días" },
      h: "{0} h",
      m: "{0} min",
      s: "{0} s",
      S: "{0} ms",
    },
  }),
};
