import { type yuga } from "yugajs";
import words from "./words/ta.js";
import duration from "./duration/ta.js";
import date from "./date/ta-IN.js";
import recurrence from "./recurrence/ta.js";

export default <yuga.LocalePack>{ tag: "ta-IN", packs: [words, duration, date, recurrence] };
