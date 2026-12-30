import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import date from "./date/fr-YT.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-YT", packs: [duration, date, recurrence] };
