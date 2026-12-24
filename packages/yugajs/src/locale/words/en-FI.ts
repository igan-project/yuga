import { type yuga } from "yugajs";
import parent from "./en-150.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "en-FI",
  serves: undefined,
  formats: {
    LT: "H.mm",
    LTS: "H.mm.ss",
    L: "DD/MM/YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY [at] H.mm",
    LLLL: "dddd, D MMMM YYYY [at] H.mm",
    l: "D/M/YYYY",
    ll: "D MMM YYYY",
    lll: "D MMM YYYY [at] H.mm",
    llll: "ddd, D MMM YYYY [at] H.mm",
  },
};
