import { type yuga } from "yugajs";
import date from "./date/gd.js";
import recurrence from "./recurrence/gd.js";

export default <yuga.LocalePack>{ tag: "gd", packs: [date, recurrence] };
