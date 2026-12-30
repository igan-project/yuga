import { type yuga } from "yugajs";
import duration from "./duration/it.js";
import date from "./date/it-SM.js";
import recurrence from "./recurrence/it.js";

export default <yuga.LocalePack>{ tag: "it-SM", packs: [duration, date, recurrence] };
