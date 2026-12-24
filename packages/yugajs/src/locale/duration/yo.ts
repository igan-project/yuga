import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "yo",
  duration: build({
    l: { y: "{0} ọ̀dún", L: [" àti", ", ", ", ", ", "] },
    s: { L: [" àti", ", ", ", ", ", "] },
    n: { L: [" àti", " ", " ", " "] },
  }),
};
