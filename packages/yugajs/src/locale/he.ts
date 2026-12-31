import { type yuga } from "yugajs";
import words from "./words/he.js";
import duration from "./duration/he.js";
import date from "./date/he.js";
import recurrence from "./recurrence/he.js";

export default <yuga.LocalePack>{ tag: "he", packs: [words, duration, date, recurrence] };
