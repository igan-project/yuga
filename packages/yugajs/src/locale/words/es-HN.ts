import { type yuga } from "yugajs";
import base from "./bs.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "es-HN",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "DD[ de ]MMMM[ de ]YYYY",
    LLL: "DD[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd DD[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
