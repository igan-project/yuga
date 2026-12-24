import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "zh-Hant-CN",
  formats: {
    LT: "Ah:mm",
    LTS: "Ah:mm:ss",
    LLL: "YYYY年M月D日 Ah:mm",
    LLLL: "YYYY年M月D日 dddd Ah:mm",
    lll: "YYYY年M月D日 Ah:mm",
    llll: "YYYY年M月D日 ddd Ah:mm",
  },
  relativeWords: {
    second: { past: "{0} 秒前", future: "{0} 秒後", plain: "{0} 秒" },
    minute: { past: "{0} 分鐘前", future: "{0} 分鐘後", plain: "{0} 分鐘" },
    hour: { past: "{0} 小時前", future: "{0} 小時後", plain: "{0} 小時" },
    day: { past: "{0} 天前", future: "{0} 天後", plain: "{0} 天" },
    week: { past: "{0} 週前", future: "{0} 週後", plain: "{0} 週" },
    month: { past: "{0} 個月前", future: "{0} 個月後", plain: "{0} 個月" },
    year: { past: "{0} 年前", future: "{0} 年後", plain: "{0} 年" },
  },
};
