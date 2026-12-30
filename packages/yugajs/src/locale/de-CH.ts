import { type yuga } from "yugajs";
import duration from "./duration/de-CH.js";
import date from "./date/de-CH.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-CH", packs: [duration, date, recurrence] };
