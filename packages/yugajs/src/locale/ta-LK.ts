import { type yuga } from "yugajs";
import words from "./words/ta-LK.js";
import duration from "./duration/ta.js";
import date from "./date/ta-LK.js";
import recurrence from "./recurrence/ta.js";

export default <yuga.LocalePack>{ tag: "ta-LK", packs: [words, duration, date, recurrence] };
