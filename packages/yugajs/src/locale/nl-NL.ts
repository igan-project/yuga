import { type yuga } from "yugajs";
import words from "./words/nl.js";
import date from "./date/nl-NL.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl-NL", packs: [words, date, recurrence] };
