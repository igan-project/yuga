import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-MC.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-MC", packs: [duration, date, recurrence] };
