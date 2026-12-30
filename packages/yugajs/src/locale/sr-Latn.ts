import { type yuga } from "yugajs";
import words from "./words/sr-Latn.js";
import date from "./date/sr-Latn.js";
import recurrence from "./recurrence/sr-Latn.js";

export default <yuga.LocalePack>{ tag: "sr-Latn", packs: [words, date, recurrence] };
