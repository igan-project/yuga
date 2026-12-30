import { type yuga } from "yugajs";
import duration from "./duration/de.js";
import date from "./date/de-IT.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-IT", packs: [duration, date, recurrence] };
