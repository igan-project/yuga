import { type yuga } from "yugajs";
import words from "./words/sq.js";
import date from "./date/sq-MK.js";
import recurrence from "./recurrence/sq.js";

export default <yuga.LocalePack>{ tag: "sq-MK", packs: [words, date, recurrence] };
