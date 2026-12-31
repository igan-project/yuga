import { type yuga } from "yugajs";
import words from "./words/ar-MA.js";
import duration from "./duration/ar-MA.js";
import date from "./date/ar-MA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-MA", packs: [words, duration, date, recurrence] };
