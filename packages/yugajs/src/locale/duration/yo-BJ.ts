import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "yo-BJ",
  duration: build({
    l: { y: "{0} ɔ̀dún", L: [" àti", ", ", ", ", ", "] },
    s: { L: [" àti", ", ", ", ", ", "] },
    n: { L: [" àti", " ", " ", " "] },
  }),
};
