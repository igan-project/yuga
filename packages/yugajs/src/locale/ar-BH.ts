import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-BH.js";
import date from "./date/ar-BH.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-BH", packs: [words, duration, date, recurrence] };
