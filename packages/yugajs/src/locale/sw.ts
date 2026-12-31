import { type yuga } from "yugajs";
import date from "./date/sw.js";
import recurrence from "./recurrence/sw.js";

export default <yuga.LocalePack>{ tag: "sw", packs: [date, recurrence] };
