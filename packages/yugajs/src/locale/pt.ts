import { type yuga } from "yugajs";
import duration from "./duration/pt.js";
import date from "./date/pt.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt", packs: [duration, date, recurrence] };
