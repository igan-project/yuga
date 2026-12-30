import { type yuga } from "yugajs";
import duration from "./duration/de.js";
import date from "./date/de-DE.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-DE", packs: [duration, date, recurrence] };
