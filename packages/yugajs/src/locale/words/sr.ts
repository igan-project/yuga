import { type yuga } from "yugajs";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "sr",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D. M. YYYY.",
    LL: "D. MMMM YYYY.",
    LLL: "D. MMMM YYYY. HH:mm",
    LLLL: "dddd, D. MMMM YYYY. HH:mm",
  },
};
