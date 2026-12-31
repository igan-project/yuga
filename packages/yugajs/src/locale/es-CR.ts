import { type yuga } from "yugajs";
import words from "./words/es-CR.js";
import duration from "./duration/es-419.js";
import date from "./date/es-CR.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-CR", packs: [words, duration, date, recurrence] };
