import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-CG.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-CG", packs: [duration, date, recurrence] };
