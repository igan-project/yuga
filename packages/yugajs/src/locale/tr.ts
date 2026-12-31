import { type yuga } from "yugajs";
import words from "./words/tr.js";
import duration from "./duration/tr.js";
import date from "./date/tr.js";
import recurrence from "./recurrence/tr.js";

export default <yuga.LocalePack>{ tag: "tr", packs: [words, duration, date, recurrence] };
