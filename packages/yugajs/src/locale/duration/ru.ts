import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ru",
  duration: build({
    s: { M: "{0} мес.", w: "{0} нед.", d: "{0} дн.", L: [" ", " ", " ", " "] },
    l: { L: [" ", " ", " ", " "] },
  }),
};
