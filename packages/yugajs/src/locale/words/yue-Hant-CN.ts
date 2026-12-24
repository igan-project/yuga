import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "yue-Hant-CN",
  meridiem: periods("上晝|下晝"),
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    LLL: "YYYY年M月D日 HH:mm",
    LLLL: "YYYY年M月D日 dddd HH:mm",
    lll: "YYYY年M月D日 HH:mm",
    llll: "YYYY年M月D日 ddd HH:mm",
    L: "YYYY/M/D",
    LL: "YYYY年M月D日",
  },
};
