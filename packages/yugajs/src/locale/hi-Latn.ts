import { type yuga } from "yugajs";
import words from "./words/hi-Latn.js";
import duration from "./duration/hi-Latn.js";
import date from "./date/hi-Latn.js";
import recurrence from "./recurrence/hi-Latn.js";

export default <yuga.LocalePack>{ tag: "hi-Latn", packs: [words, duration, date, recurrence] };
