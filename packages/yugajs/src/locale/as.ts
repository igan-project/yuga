import { type yuga } from "yugajs";
import date from "./date/as.js";
import recurrence from "./recurrence/as.js";

export default <yuga.LocalePack>{ tag: "as", packs: [date, recurrence] };
