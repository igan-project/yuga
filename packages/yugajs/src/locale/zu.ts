import { type yuga } from "yugajs";
import date from "./date/zu.js";
import recurrence from "./recurrence/zu.js";

export default <yuga.LocalePack>{ tag: "zu", packs: [date, recurrence] };
