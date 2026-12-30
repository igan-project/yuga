import { type yuga } from "yugajs";
import date from "./date/ka.js";
import recurrence from "./recurrence/ka.js";

export default <yuga.LocalePack>{ tag: "ka", packs: [date, recurrence] };
