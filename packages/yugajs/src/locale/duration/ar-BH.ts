import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

// NOTE: Arabic with the digits the region writes (Arabic-Indic ones), the engine's own: `ar` has Latin digits.
export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ar-BH",
  duration: build({
    n: {
      y: "{0} سنة",
      M: {
        zero: "{0} شهر",
        one: "شهر",
        two: "شهران",
        few: "{0} أشهر",
        many: "{0} شهرًا",
        other: "{0} شهر",
      },
      w: "{0} أ",
      d: "{0} ي",
      h: "{0} س",
      m: "{0} د",
      s: "{0} ث",
      S: "{0} ملي ث",
      L: [" و", " و", " و", " و"],
    },
    l: { L: [" و", "، و", "، و", "، و"] },
    s: { L: [" و", "، و", "، و", "، و"] },
  }),
};
