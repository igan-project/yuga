import { type yuga } from "yugajs";
import duration from "./duration/de-AT.js";
import date from "./date/de-AT.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-AT", packs: [duration, date, recurrence] };
