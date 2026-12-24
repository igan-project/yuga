import { type yuga } from "yugajs";
import { dotted } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  meridiem: dotted,
  tag: "es-419",
  serves:
    "es-AR es-BO es-BR es-BZ es-CL es-CO es-CR es-CU es-DO es-EC es-GT es-HN es-JP es-MX es-NI es-PA es-PE es-PR es-PY es-SV es-US es-UY es-VE",
  formats: {
    LT: "h:mm A",
    LTS: "h:mm:ss A",
    L: "D/M/YYYY",
    LL: "D[ de ]MMMM[ de ]YYYY",
    LLL: "D[ de ]MMMM[ de ]YYYY[ a las ]h:mm A",
    LLLL: "dddd, D[ de ]MMMM[ de ]YYYY, h:mm A",
  },
};
