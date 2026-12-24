import { type yuga } from "yugajs";
import parent from "./en-150.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "en-CH",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "DD.MM.YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY [at] HH:mm",
    LLLL: "dddd, D MMMM YYYY [at] HH:mm",
    l: "D.M.YYYY",
    ll: "D MMM YYYY",
    lll: "D MMM YYYY [at] HH:mm",
    llll: "ddd, D MMM YYYY [at] HH:mm",
  },
};
