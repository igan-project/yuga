import { type yuga } from "yugajs";
import words from "./words/sq.js";
import date from "./date/sq.js";
import recurrence from "./recurrence/sq.js";

export default <yuga.LocalePack>{ tag: "sq", packs: [words, date, recurrence] };
