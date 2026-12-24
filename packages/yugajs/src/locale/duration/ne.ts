import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ne",
  duration: build({
    l: { L: [", ", ", ", ", ", ", "] },
    s: { L: [" ", ", ", ", ", ", "] },
    n: { L: [" ", " ", " ", " "] },
  }),
};
