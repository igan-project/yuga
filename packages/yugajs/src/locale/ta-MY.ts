import { type yuga } from "yugajs";
import words from "./words/ta.js";
import duration from "./duration/ta.js";
import date from "./date/ta-MY.js";
import recurrence from "./recurrence/ta.js";

export default <yuga.LocalePack>{ tag: "ta-MY", packs: [words, duration, date, recurrence] };
