import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";
import serves from "../serves/zh-HK.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "zh-HK",
  serves,
  duration: build({
    l: {
      y: "{0} 年",
      M: "{0} 個月",
      w: "{0} 星期",
      d: "{0} 日",
      h: "{0} 小時",
      m: "{0} 分鐘",
      s: "{0} 秒",
      S: "{0} 毫秒",
      u: "{0} 微秒",
      n: "{0} 納秒",
      L: [" ", " ", " ", " "],
    },
    s: {
      y: "{0} 年",
      M: "{0} 個月",
      w: "{0} 星期",
      d: "{0} 日",
      h: "{0} 小時",
      m: "{0} 分鐘",
      s: "{0} 秒",
      S: "{0} 毫秒",
      u: "{0} 微秒",
      n: "{0} 納秒",
      L: [" ", " ", " ", " "],
    },
  }),
};
