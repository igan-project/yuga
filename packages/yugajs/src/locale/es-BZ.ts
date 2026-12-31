import { type yuga } from "yugajs";
import words from "./words/es-BZ.js";
import duration from "./duration/es-419.js";
import date from "./date/es-BZ.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-BZ", packs: [words, duration, date, recurrence] };
