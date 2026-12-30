import { type yuga } from "yugajs";
import words from "./words/es-PH.js";
import duration from "./duration/es.js";
import date from "./date/es-PH.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-PH", packs: [words, duration, date, recurrence] };
