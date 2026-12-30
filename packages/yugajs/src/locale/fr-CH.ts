import { type yuga } from "yugajs";
import duration from "./duration/fr-CH.js";
import date from "./date/fr-CH.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-CH", packs: [duration, date, recurrence] };
