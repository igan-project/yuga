import { type yuga } from "yugajs";
import words from "./words/ig.js";
import duration from "./duration/ig.js";
import date from "./date/ig.js";
import recurrence from "./recurrence/ig.js";

export default <yuga.LocalePack>{ tag: "ig", packs: [words, duration, date, recurrence] };
