import { type yuga } from "yugajs";
import duration from "./duration/it.js";
import date from "./date/it-VA.js";
import recurrence from "./recurrence/it.js";

export default <yuga.LocalePack>{ tag: "it-VA", packs: [duration, date, recurrence] };
