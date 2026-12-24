import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  kind: "duration",
  tag: "ja",
  duration: build({
    l: {
      y: "{0} 年",
      M: "{0} か月",
      w: "{0} 週間",
      d: "{0} 日",
      h: "{0} 時間",
      m: "{0} 分",
      s: "{0} 秒",
      S: "{0} ミリ秒",
      u: "{0} マイクロ秒",
      n: "{0} ナノ秒",
    },
    s: {
      y: "{0} 年",
      M: "{0} か月",
      w: "{0} 週間",
      d: "{0} 日",
      h: "{0} 時間",
      m: "{0} 分",
      s: "{0} 秒",
    },
    n: { d: "{0}d", h: "{0}h", m: "{0}m", s: "{0}s" },
  }),
};
