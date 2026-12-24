import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "ja",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "YYYY/MM/DD",
    LL: "YYYY年M月D日",
    LLL: "YYYY年M月D日 H:mm",
    LLLL: "YYYY年M月D日dddd H:mm",
  },
  relativeWords: {
    second: { plain: "{0} 秒" },
    minute: { plain: "{0} 分" },
    hour: { plain: "{0} 時間" },
    day: { plain: "{0} 日" },
    week: { plain: "{0} 週間" },
    month: { plain: "{0} か月" },
    year: { plain: "{0} 年" },
  },
};
