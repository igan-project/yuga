import { type yuga } from "yugajs";
import words from "./words/es-BO.js";
import duration from "./duration/es-419.js";
import date from "./date/es-BO.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-BO", packs: [words, duration, date, recurrence] };
