import { type yuga } from "yugajs";
import words from "./words/es-AR.js";
import duration from "./duration/es-AR.js";
import date from "./date/es-AR.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-AR", packs: [words, duration, date, recurrence] };
