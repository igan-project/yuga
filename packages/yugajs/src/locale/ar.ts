import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar.js";
import date from "./date/ar.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar", packs: [words, duration, date, recurrence] };
