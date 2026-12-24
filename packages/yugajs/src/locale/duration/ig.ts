import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ig",
  duration: build({
    l: {
      y: "{0} Ọtụtụ Afọ",
      M: "{0} Ọnwa",
      w: "{0} Ọtụtụ Izu",
      d: "{0} Ọtụtụ Ubochi",
      h: "{0} Ọtụtụ awa",
      m: "{0} nkeji",
      s: "{0} sekọnd",
      L: [", ", ", ", ", ", ", "],
    },
    s: {
      M: "{0} mths",
      w: "{0} wks",
      d: "{0} Ọtụtụ Ubochi",
      h: "{0} awa",
      L: [", ", ", ", ", ", ", "],
    },
    n: { M: "{0} mths", w: "{0}w", d: "{0} Ọtụtụ Ubochi", h: "{0} awa", L: [" ", ", ", ", ", " "] },
  }),
};
