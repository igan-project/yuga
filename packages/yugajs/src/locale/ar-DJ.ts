import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-DJ.js";
import date from "./date/ar-DJ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-DJ", packs: [words, duration, date, recurrence] };
