import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "hr",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "DD. MM. YYYY.",
    LL: "D. MMMM YYYY.",
    LLL: "D. MMMM YYYY[. u ]HH:mm",
    LLLL: "dddd, D. MMMM YYYY[. u ]HH:mm",
  },
};
