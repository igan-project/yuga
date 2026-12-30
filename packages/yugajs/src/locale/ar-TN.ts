import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar.js";
import date from "./date/ar-TN.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-TN", packs: [words, duration, date, recurrence] };
