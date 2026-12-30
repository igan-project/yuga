import { type yuga } from "yugajs";
import words from "./words/nl.js";
import date from "./date/nl-SR.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl-SR", packs: [words, date, recurrence] };
