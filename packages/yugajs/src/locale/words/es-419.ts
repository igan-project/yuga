import { type yuga } from "yugajs";
import { dotted } from "../../addons/locales/periods.js";
import serves from "../serves/es-419.js";

export default <yuga.WordsPack>{
  kind: "words",
  meridiem: dotted,
  tag: "es-419",
  serves,
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
