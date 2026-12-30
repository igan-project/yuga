import { type yuga } from "yugajs";
import duration from "./duration/fr-LU.js";
import date from "./date/fr.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-LU", packs: [duration, date, recurrence] };
