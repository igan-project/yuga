import { type yuga } from "yugajs";
import words from "./words/sr.js";
import date from "./date/sr-Cyrl.js";
import recurrence from "./recurrence/sr.js";

export default <yuga.LocalePack>{ tag: "sr-Cyrl", packs: [words, date, recurrence] };
