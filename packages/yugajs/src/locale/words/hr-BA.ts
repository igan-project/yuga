import { type yuga } from "yugajs";
import parent from "./hr.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "hr-BA",
  serves: undefined,
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D. M. YYYY.",
    LL: "D. MMMM YYYY.",
    LLL: "D. MMMM YYYY[. u ]HH:mm",
    LLLL: "dddd, D. MMMM YYYY[. u ]HH:mm",
  },
};
