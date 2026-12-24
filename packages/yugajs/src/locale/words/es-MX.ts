import { type yuga } from "yugajs";
import { dotted } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  meridiem: dotted,
  tag: "es-MX",
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "DD/MM/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
