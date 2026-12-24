import { type yuga } from "yugajs";
import parent from "./zh.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "zh-Hans-SG",
  serves: undefined,
  formats: {
    LT: "Ah:mm",
    LTS: "Ah:mm:ss",
    L: "DD/MM/YYYY",
    LL: "YYYY年M月D日",
    LLL: "YYYY年M月D日 Ah:mm",
    LLLL: "YYYY年M月D日dddd Ah:mm",
  },
};
