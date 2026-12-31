import { type yuga } from "yugajs";
import words from "./words/pt-PT.js";
import duration from "./duration/pt-PT.js";
import date from "./date/pt-LU.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-LU", packs: [words, duration, date, recurrence] };
