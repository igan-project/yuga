import { type yuga } from "yugajs";
import words from "./words/te.js";
import date from "./date/te.js";
import recurrence from "./recurrence/te.js";

export default <yuga.LocalePack>{ tag: "te", packs: [words, date, recurrence] };
