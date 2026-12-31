import { type yuga } from "yugajs";
import date from "./date/is.js";
import recurrence from "./recurrence/is.js";

export default <yuga.LocalePack>{ tag: "is", packs: [date, recurrence] };
