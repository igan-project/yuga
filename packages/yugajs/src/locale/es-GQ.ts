import { type yuga } from "yugajs";
import words from "./words/es.js";
import duration from "./duration/es.js";
import date from "./date/es-GQ.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-GQ", packs: [words, duration, date, recurrence] };
