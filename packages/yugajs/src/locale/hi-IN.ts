import { type yuga } from "yugajs";
import words from "./words/hi.js";
import duration from "./duration/hi.js";
import date from "./date/hi-IN.js";
import recurrence from "./recurrence/hi.js";

export default <yuga.LocalePack>{ tag: "hi-IN", packs: [words, duration, date, recurrence] };
