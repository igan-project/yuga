import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-IQ.js";
import date from "./date/ar-IQ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-IQ", packs: [words, duration, date, recurrence] };
