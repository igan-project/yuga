import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-PS.js";
import date from "./date/ar-PS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-PS", packs: [words, duration, date, recurrence] };
