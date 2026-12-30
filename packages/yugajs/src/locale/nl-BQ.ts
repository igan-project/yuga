import { type yuga } from "yugajs";
import words from "./words/nl.js";
import date from "./date/nl-BQ.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl-BQ", packs: [words, date, recurrence] };
