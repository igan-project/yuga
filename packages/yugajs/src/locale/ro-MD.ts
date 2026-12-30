import { type yuga } from "yugajs";
import duration from "./duration/ro.js";
import date from "./date/ro-MD.js";
import recurrence from "./recurrence/ro.js";

export default <yuga.LocalePack>{ tag: "ro-MD", packs: [duration, date, recurrence] };
