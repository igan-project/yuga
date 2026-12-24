import { type yuga } from "yugajs";
import base from "./bs.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "ca",
  serves: undefined,
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D/M/YYYY",
    LL: "D MMMM[ del ]YYYY",
    LLL: "D MMMM[ del ]YYYY[, a les ]H:mm",
    LLLL: "dddd, D MMMM[ del ]YYYY[, a les ]H:mm",
  },
  weekdaysShort: ["dg.", "dl.", "dt.", "dc.", "dj.", "dv.", "ds."],
  $monthsShort: [
    "de gen.",
    "de febr.",
    "de març",
    "d’abr.",
    "de maig",
    "de juny",
    "de jul.",
    "d’ag.",
    "de set.",
    "d’oct.",
    "de nov.",
    "de des.",
  ],
};
