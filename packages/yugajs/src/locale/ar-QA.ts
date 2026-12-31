import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-QA.js";
import date from "./date/ar-QA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-QA", packs: [words, duration, date, recurrence] };
