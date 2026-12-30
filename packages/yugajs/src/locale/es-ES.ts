import { type yuga } from "yugajs";
import words from "./words/es.js";
import duration from "./duration/es-ES.js";
import date from "./date/es-ES.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-ES", packs: [words, duration, date, recurrence] };
