import { type yuga } from "yugajs";
import date from "./date/lt.js";
import recurrence from "./recurrence/lt.js";

export default <yuga.LocalePack>{ tag: "lt", packs: [date, recurrence] };
