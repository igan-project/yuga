import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-ER.js";
import date from "./date/ar-ER.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-ER", packs: [words, duration, date, recurrence] };
