import { type yuga } from "yugajs";
import words from "./words/ar-LB.js";
import duration from "./duration/ar-LB.js";
import date from "./date/ar-LB.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-LB", packs: [words, duration, date, recurrence] };
