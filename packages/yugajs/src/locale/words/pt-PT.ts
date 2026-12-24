import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

// NOTE: CLDR's abbreviated weekdays of Portugal are the plain names ("terça", not "ter."): Apple's
// ICU data (Safari on macOS, as on CI's Mac) abbreviates them. The regions that follow
// `pt-PT` (`pt-AO`, `pt-MZ`) have it too.
export default <yuga.WordsPack>{
  kind: "words",
  tag: "pt-PT",
  serves: "pt-AO pt-CH pt-CV pt-FR pt-GQ pt-GW pt-LU pt-MO pt-MZ pt-ST pt-TL",
  meridiem: periods("a.m.|p.m."),
  weekdaysShort: ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"],
};
