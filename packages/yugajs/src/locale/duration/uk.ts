import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "uk",
  duration: build({
    n: { d: "{0}д", h: "{0}г", m: "{0}х", s: "{0}с", L: [" і ", ", ", ", ", " і "] },
    s: { L: [" і ", ", ", ", ", " і "] },
  }),
};
