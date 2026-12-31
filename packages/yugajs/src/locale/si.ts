import { type yuga } from "yugajs";
import date from "./date/si.js";
import recurrence from "./recurrence/si.js";

export default <yuga.LocalePack>{ tag: "si", packs: [date, recurrence] };
