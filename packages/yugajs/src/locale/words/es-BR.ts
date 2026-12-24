import { type yuga } from "yugajs";
import { dotted } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  meridiem: dotted,
  tag: "es-BR",
  formats: {
    LT: "HH:mm",
    LTS: "HH:mm:ss",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]HH:mm",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, HH:mm",
  },
};
