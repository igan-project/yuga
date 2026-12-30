import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-MU.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-MU", packs: [duration, date, recurrence] };
