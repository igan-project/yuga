import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "sk",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D. M. YYYY",
    LL: "D. MMMM YYYY",
    LLL: "D. MMMM YYYY[ o ]H:mm",
    LLLL: "dddd D. MMMM YYYY[ o ]H:mm",
  },
};
