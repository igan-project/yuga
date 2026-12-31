import { type yuga } from "yugajs";
import words from "./words/hr-BA.js";
import duration from "./duration/hr.js";
import date from "./date/hr-BA.js";
import recurrence from "./recurrence/hr.js";

export default <yuga.LocalePack>{ tag: "hr-BA", packs: [words, duration, date, recurrence] };
