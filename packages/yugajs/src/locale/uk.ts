import { type yuga } from "yugajs";
import duration from "./duration/uk.js";
import date from "./date/uk.js";
import recurrence from "./recurrence/uk.js";

export default <yuga.LocalePack>{ tag: "uk", packs: [duration, date, recurrence] };
