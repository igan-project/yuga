import { type yuga } from "yugajs";
import words from "./words/ga.js";
import date from "./date/ga-GB.js";
import recurrence from "./recurrence/ga.js";

export default <yuga.LocalePack>{ tag: "ga-GB", packs: [words, date, recurrence] };
