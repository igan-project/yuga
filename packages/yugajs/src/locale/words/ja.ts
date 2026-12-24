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
};
