import { type yuga } from "yugajs";
import base from "./bs.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "ca",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D/M/YYYY",
    LL: "D MMMM[ del ]YYYY",
    LLL: "D MMMM[ del ]YYYY[, a les ]H:mm",
    LLLL: "dddd, D MMMM[ del ]YYYY[, a les ]H:mm",
  },
};
