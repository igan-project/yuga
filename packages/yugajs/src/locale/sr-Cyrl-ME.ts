import { type yuga } from "yugajs";
import words from "./words/sr.js";
import date from "./date/sr-Cyrl-ME.js";
import recurrence from "./recurrence/sr.js";

export default <yuga.LocalePack>{ tag: "sr-Cyrl-ME", packs: [words, date, recurrence] };
