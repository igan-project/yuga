import { type yuga } from "yugajs";
import base from "./nb.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "es-BZ",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]HH:mm",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, HH:mm",
  },
};
