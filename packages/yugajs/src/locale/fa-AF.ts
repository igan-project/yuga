import { type yuga } from "yugajs";
import words from "./words/fa.js";
import duration from "./duration/fa.js";
import date from "./date/fa-AF.js";
import recurrence from "./recurrence/fa.js";

export default <yuga.LocalePack>{ tag: "fa-AF", packs: [words, duration, date, recurrence] };
