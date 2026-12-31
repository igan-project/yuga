import { type yuga } from "yugajs";
import date from "./date/fil.js";
import recurrence from "./recurrence/fil.js";

export default <yuga.LocalePack>{ tag: "fil", packs: [date, recurrence] };
