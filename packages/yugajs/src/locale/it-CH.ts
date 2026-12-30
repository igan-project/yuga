import { type yuga } from "yugajs";
import duration from "./duration/it-CH.js";
import date from "./date/it-CH.js";
import recurrence from "./recurrence/it.js";

export default <yuga.LocalePack>{ tag: "it-CH", packs: [duration, date, recurrence] };
