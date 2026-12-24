import { type yuga } from "yugajs";
import serves from "../serves/zh-HK.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "zh-HK",
  serves,
  formats: {
    LT: "Ah:mm",
    LTS: "Ah:mm:ss",
    L: "D/M/YYYY",
    LL: "YYYY年M月D日",
    LLL: "YYYY年M月D日 Ah:mm",
    LLLL: "YYYY年M月D日dddd Ah:mm",
  },
  relativeWords: {
    second: { past: "{0} 秒前", future: "{0} 秒後", plain: "{0} 秒" },
    minute: { past: "{0} 分鐘前", future: "{0} 分鐘後", plain: "{0} 分鐘" },
    hour: { past: "{0} 小時前", future: "{0} 小時後", plain: "{0} 小時" },
    day: { past: "{0} 日前", future: "{0} 日後", plain: "{0} 日" },
    week: { past: "{0} 星期前", future: "{0} 星期後", plain: "{0} 星期" },
    month: { past: "{0} 個月前", future: "{0} 個月後", plain: "{0} 個月" },
    year: { past: "{0} 年前", future: "{0} 年後", plain: "{0} 年" },
  },
};
