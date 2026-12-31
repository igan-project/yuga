import { type yuga } from "yugajs";
import words from "./words/sv.js";
import duration from "./duration/sv.js";
import date from "./date/sv.js";
import recurrence from "./recurrence/sv.js";

export default <yuga.LocalePack>{ tag: "sv", packs: [words, duration, date, recurrence] };
