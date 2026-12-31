import { type yuga } from "yugajs";
import date from "./date/mn.js";
import recurrence from "./recurrence/mn.js";

export default <yuga.LocalePack>{ tag: "mn", packs: [date, recurrence] };
