import { type yuga } from "yugajs";
import words from "./words/es-CO.js";
import duration from "./duration/es-CO.js";
import date from "./date/es-CO.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-CO", packs: [words, duration, date, recurrence] };
