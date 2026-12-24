import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "fa",
  duration: build({
    l: { L: [" و ", "،‏ ", "،‏ ", "، و "] },
    s: { L: ["،‏ ", "،‏ ", "،‏ ", "، و "] },
    n: { L: [" ", " ", " ", " "] },
  }),
};
