import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-CI.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-CI", packs: [duration, date, recurrence] };
