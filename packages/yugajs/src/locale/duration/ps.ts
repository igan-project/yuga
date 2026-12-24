import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ps",
  duration: build({
    l: {
      L: [" او ", ", ", ", ", ", "],
      h: { one: "{0} ساعت", other: "{0} h" },
      S: { one: "{0} ملی ثانیه", other: "{0} ملی ثانیې" },
      s: { one: "{0} ثانیه", other: "{0} ثانیې" },
      w: "{0} اونۍ",
    },
    s: { L: [" و ", ", ", ", ", ", "] },
    n: { L: [" ", " ", " ", " "] },
  }),
};
