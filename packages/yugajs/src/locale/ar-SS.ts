import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SS.js";
import date from "./date/ar-SS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SS", packs: [words, duration, date, recurrence] };
