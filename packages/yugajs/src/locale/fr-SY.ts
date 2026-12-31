import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-SY.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-SY", packs: [duration, date, recurrence] };
