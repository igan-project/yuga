import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SO.js";
import date from "./date/ar-SO.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SO", packs: [words, duration, date, recurrence] };
