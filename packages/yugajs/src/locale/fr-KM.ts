import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-KM.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-KM", packs: [duration, date, recurrence] };
