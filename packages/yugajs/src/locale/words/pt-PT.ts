import { type yuga } from "yugajs";

// NOTE: CLDR's abbreviated weekdays of Portugal are the plain names ("terça", not "ter."): Apple's
// data (Safari on macOS 15 and later's CI image) abbreviates them. The regions that follow
// `pt-PT` (`pt-AO`, `pt-MZ`) have it too.
export default <yuga.WordsPack>{
  weekdaysShort: ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"],
};
