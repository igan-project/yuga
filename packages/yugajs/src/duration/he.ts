import { type yuga } from "yugajs";
import { build } from "../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({
    l: {
      y: { other: "{0} שנים", one: "{0} שנה", two: "{0} שנים" },
      d: { other: "{0} ימים", one: "{0} יום", two: "יומיים" },
      L: [", ", ", ", ", ", " ו-"],
    },
    s: { y: { other: "{0} שנים", one: "{0} שנה", two: "{0} שנים" }, L: [", ", ", ", ", ", ", "] },
    n: { w: "{0} ש′", d: "{0} י׳", h: "{0} שע׳", L: [" ", " ", " ", " "] },
  }),
};
