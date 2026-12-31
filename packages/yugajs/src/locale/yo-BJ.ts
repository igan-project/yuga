import { type yuga } from "yugajs";
import words from "./words/yo-BJ.js";
import duration from "./duration/yo-BJ.js";
import date from "./date/yo-BJ.js";
import recurrence from "./recurrence/yo.js";

export default <yuga.LocalePack>{ tag: "yo-BJ", packs: [words, duration, date, recurrence] };
