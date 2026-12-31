import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-EG.js";
import date from "./date/ar-EG.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-EG", packs: [words, duration, date, recurrence] };
