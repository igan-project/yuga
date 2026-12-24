import { type yuga } from "yugajs";
import base from "./bs.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "es",
  formats: {
    LT: "H:mm",
    LTS: "H:mm:ss",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]H:mm",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, H:mm",
  },
};
