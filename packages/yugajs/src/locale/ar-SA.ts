import { type yuga } from "yugajs";
import words from "./words/ar-SA.js";
import duration from "./duration/ar-SA.js";
import date from "./date/ar-SA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SA", packs: [words, duration, date, recurrence] };
