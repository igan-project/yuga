import { type yuga } from "yugajs";
import parent from "./es.js";

export default <yuga.WordsPack>{
  ...parent,
  kind: "words",
  tag: "es-PH",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
