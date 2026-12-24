import { type yuga } from "yugajs";

// NOTE: CLDR's abbreviated weekdays of Portugal are the plain names ("terça", not "ter."): Apple's
// ICU data (Safari on macOS, as on CI's Mac) abbreviates them. The regions that follow
// `pt-PT` (`pt-AO`, `pt-MZ`) have it too.
export default <yuga.WordsPack>{
  weekdaysShort: ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"],
};
