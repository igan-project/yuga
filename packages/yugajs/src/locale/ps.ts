import { type yuga } from "yugajs";
import words from "./words/ps.js";
import duration from "./duration/ps.js";
import date from "./date/ps.js";
import recurrence from "./recurrence/ps.js";

export default <yuga.LocalePack>{ tag: "ps", packs: [words, duration, date, recurrence] };
