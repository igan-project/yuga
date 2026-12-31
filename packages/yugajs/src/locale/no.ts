import { type yuga } from "yugajs";
import words from "./words/no.js";
import duration from "./duration/no.js";
import date from "./date/no.js";
import recurrence from "./recurrence/no.js";

export default <yuga.LocalePack>{ tag: "no", packs: [words, duration, date, recurrence] };
