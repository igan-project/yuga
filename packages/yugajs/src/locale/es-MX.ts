import { type yuga } from "yugajs";
import words from "./words/es-MX.js";
import duration from "./duration/es-MX.js";
import date from "./date/es-MX.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-MX", packs: [words, duration, date, recurrence] };
