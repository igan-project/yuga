import { type yuga } from "yugajs";
import words from "./words/sv-FI.js";
import duration from "./duration/sv.js";
import date from "./date/sv-FI.js";
import recurrence from "./recurrence/sv.js";

export default <yuga.LocalePack>{ tag: "sv-FI", packs: [words, duration, date, recurrence] };
