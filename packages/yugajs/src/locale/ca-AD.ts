import { type yuga } from "yugajs";
import words from "./words/ca-AD.js";
import duration from "./duration/ca.js";
import date from "./date/ca-AD.js";
import recurrence from "./recurrence/ca.js";

export default <yuga.LocalePack>{ tag: "ca-AD", packs: [words, duration, date, recurrence] };
