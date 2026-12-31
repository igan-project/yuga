import { type yuga } from "yugajs";
import words from "./words/ar-JO.js";
import duration from "./duration/ar-JO.js";
import date from "./date/ar-JO.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-JO", packs: [words, duration, date, recurrence] };
