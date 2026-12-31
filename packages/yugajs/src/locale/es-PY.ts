import { type yuga } from "yugajs";
import words from "./words/es-PY.js";
import duration from "./duration/es-419.js";
import date from "./date/es-PY.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-PY", packs: [words, duration, date, recurrence] };
