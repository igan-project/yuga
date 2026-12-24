import { type yuga } from "yugajs";
import parent from "./sv.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "sv-FI",
  serves: undefined,
  formats: {
    LT: "H.mm",
    LTS: "H.mm.ss",
    L: "D.M.YYYY",
    LL: "D MMMM YYYY",
    LLL: "D MMMM YYYY[ kl. ]H.mm",
    LLLL: "dddd D MMMM YYYY[ kl. ]H.mm",
  },
};
