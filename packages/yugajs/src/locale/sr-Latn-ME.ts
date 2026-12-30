import { type yuga } from "yugajs";
import words from "./words/sr-Latn.js";
import date from "./date/sr-Latn-ME.js";
import recurrence from "./recurrence/sr-Latn.js";

export default <yuga.LocalePack>{ tag: "sr-Latn-ME", packs: [words, date, recurrence] };
