import { type yuga } from "yugajs";
import words from "./words/hr.js";
import duration from "./duration/hr.js";
import date from "./date/hr.js";
import recurrence from "./recurrence/hr.js";

export default <yuga.LocalePack>{ tag: "hr", packs: [words, duration, date, recurrence] };
