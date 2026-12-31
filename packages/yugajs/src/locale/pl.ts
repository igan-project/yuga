import { type yuga } from "yugajs";
import words from "./words/pl.js";
import duration from "./duration/pl.js";
import date from "./date/pl.js";
import recurrence from "./recurrence/pl.js";

export default <yuga.LocalePack>{ tag: "pl", packs: [words, duration, date, recurrence] };
