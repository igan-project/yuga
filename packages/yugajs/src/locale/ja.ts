import { type yuga } from "yugajs";
import words from "./words/ja.js";
import duration from "./duration/ja.js";
import date from "./date/ja.js";
import recurrence from "./recurrence/ja.js";

export default <yuga.LocalePack>{ tag: "ja", packs: [words, duration, date, recurrence] };
