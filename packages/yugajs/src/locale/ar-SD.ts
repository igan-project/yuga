import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SD.js";
import date from "./date/ar-SD.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SD", packs: [words, duration, date, recurrence] };
