import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "zh-Hant",
  duration: build({
    l: {
      y: "{0} 年",
      M: "{0} 個月",
      w: "{0} 週",
      d: "{0} 天",
      h: "{0} 小時",
      m: "{0} 分鐘",
      s: "{0} 秒",
      S: "{0} 毫秒",
      u: "{0} 微秒",
      n: "{0} 奈秒",
      L: [" ", " ", " ", " "],
    },
    s: {
      y: "{0} 年",
      M: "{0} 個月",
      w: "{0} 週",
      d: "{0} 天",
      h: "{0} 小時",
      m: "{0} 分鐘",
      s: "{0} 秒",
      S: "{0} 毫秒",
      u: "{0} 微秒",
      n: "{0} 奈秒",
      L: [" ", " ", " ", " "],
    },
    n: {
      y: "{0} 年",
      M: "{0} 個月",
      w: "{0} 週",
      d: "{0} 天",
      h: "{0} 小時",
      m: "{0} 分鐘",
      s: "{0} 秒",
      S: "{0} 毫秒",
    },
  }),
};
