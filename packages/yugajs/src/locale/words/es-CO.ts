import { type yuga } from "yugajs";
import base from "./es-CL.js";

export default <yuga.WordsPack>{
  ...base,
  tag: "es-CO",
  serves: undefined,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/MM/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
