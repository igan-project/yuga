import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "vi",
  duration: build({
    n: {
      y: "{0} năm",
      M: "{0} tháng",
      w: "{0} tuần",
      d: "{0} ngày",
      h: "{0} giờ",
      m: "{0} phút",
      s: "{0} giây",
      S: "{0} mili giây",
    },
  }),
};
