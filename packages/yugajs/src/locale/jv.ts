import { type yuga } from "yugajs";
import date from "./date/jv.js";
import recurrence from "./recurrence/jv.js";

export default <yuga.LocalePack>{ tag: "jv", packs: [date, recurrence] };
