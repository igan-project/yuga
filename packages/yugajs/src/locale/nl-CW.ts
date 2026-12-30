import { type yuga } from "yugajs";
import words from "./words/nl.js";
import date from "./date/nl-CW.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl-CW", packs: [words, date, recurrence] };
