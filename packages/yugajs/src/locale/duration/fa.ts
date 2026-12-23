import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({
    l: { L: [" و ", "،‏ ", "،‏ ", "، و "] },
    s: { L: ["،‏ ", "،‏ ", "،‏ ", "، و "] },
    n: { L: [" ", " ", " ", " "] },
  }),
};
