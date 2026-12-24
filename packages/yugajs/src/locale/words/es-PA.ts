import { type yuga } from "yugajs";
import base from "./bs.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "es-PA",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "MM/DD/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
