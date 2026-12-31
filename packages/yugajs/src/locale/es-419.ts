import { type yuga } from "yugajs";
import words from "./words/es-419.js";
import duration from "./duration/es-419.js";
import date from "./date/es-419.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-419", packs: [words, duration, date, recurrence] };
