import { type yuga } from "yugajs";
import { periods } from "../../addons/locales/periods.js";

export default <yuga.WordsPack>{
  kind: "words",
  tag: "no",
  meridiem: periods("a.m.|p.m."),
};
