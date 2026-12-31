import { type yuga } from "yugajs";
import words from "./words/or.js";
import date from "./date/or.js";
import recurrence from "./recurrence/or.js";

export default <yuga.LocalePack>{ tag: "or", packs: [words, date, recurrence] };
