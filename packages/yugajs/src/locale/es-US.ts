import { type yuga } from "yugajs";
import words from "./words/es-US.js";
import duration from "./duration/es-US.js";
import date from "./date/es-US.js";
import recurrence from "./recurrence/es.js";

export default <yuga.LocalePack>{ tag: "es-US", packs: [words, duration, date, recurrence] };
