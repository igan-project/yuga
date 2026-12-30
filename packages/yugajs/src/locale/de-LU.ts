import { type yuga } from "yugajs";
import duration from "./duration/de.js";
import date from "./date/de-LU.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-LU", packs: [duration, date, recurrence] };
