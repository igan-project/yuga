import { type yuga } from "yugajs";
import words from "./words/es-PE.js";
import duration from "./duration/es-PE.js";
import date from "./date/es-PE.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-PE", packs: [words, duration, date, recurrence] };
