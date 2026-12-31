import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-MR.js";
import date from "./date/ar-MR.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-MR", packs: [words, duration, date, recurrence] };
