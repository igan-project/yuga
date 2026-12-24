import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";
import serves from "../serves/pt-PT.js";

// NOTE: CLDR's abbreviated weekdays of Portugal are the plain names ("terça", not "ter."): Apple's
// ICU data (Safari on macOS, as on CI's Mac) abbreviates them. The regions that follow
// `pt-PT` (`pt-AO`, `pt-MZ`) have it too.
export default <yuga.WordsPack>{
  kind: "words",
  tag: "pt-PT",
  serves,
  meridiem: periods("a.m.|p.m."),
  weekdaysShort: ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"],
};
