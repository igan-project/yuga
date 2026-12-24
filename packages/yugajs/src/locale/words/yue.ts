import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "yue",
  formats: {
    LT: "Ah:mm",
    LTS: "Ah:mm:ss",
    L: "YYYY/M/D",
    LL: "YYYY年M月D日",
    LLL: "YYYY年M月D日 Ah:mm",
    LLLL: "YYYY年M月D日 dddd Ah:mm",
  },
  meridiem: periods("上晝|下晝"),
};
