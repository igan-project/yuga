import { type yuga } from "yugajs";
import date from "./date/sl.js";
import recurrence from "./recurrence/sl.js";

export default <yuga.LocalePack>{ tag: "sl", packs: [date, recurrence] };
