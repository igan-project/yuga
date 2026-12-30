import { type yuga } from "yugajs";
import words from "./words/fi.js";
import duration from "./duration/fi.js";
import date from "./date/fi.js";
import recurrence from "./recurrence/fi.js";

export default <yuga.LocalePack>{ tag: "fi", packs: [words, duration, date, recurrence] };
