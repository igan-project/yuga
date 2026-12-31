import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SY.js";
import date from "./date/ar-SY.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SY", packs: [words, duration, date, recurrence] };
