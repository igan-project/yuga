import { type yuga } from "yugajs";
import duration from "./duration/de.js";
import date from "./date/de.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de", packs: [duration, date, recurrence] };
