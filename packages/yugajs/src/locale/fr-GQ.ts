import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-GQ.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-GQ", packs: [duration, date, recurrence] };
