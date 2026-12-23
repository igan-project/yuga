import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({
    l: { L: [" እና ", "፣ ", "፣ ", " እና "] },
    s: { L: [" እና ", "፣ ", "፣ ", " እና "] },
    n: { L: [" እና ", "፣ ", "፣ ", " እና "] },
  }),
};
