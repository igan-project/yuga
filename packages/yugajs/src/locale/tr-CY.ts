import { type yuga } from "yugajs";
import words from "./words/tr.js";
import duration from "./duration/tr.js";
import date from "./date/tr-CY.js";
import recurrence from "./recurrence/tr.js";

export default <yuga.LocalePack>{ tag: "tr-CY", packs: [words, duration, date, recurrence] };
