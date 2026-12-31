import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-AE.js";
import date from "./date/ar-AE.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-AE", packs: [words, duration, date, recurrence] };
