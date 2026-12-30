import { type yuga } from "yugajs";
import words from "./words/ps-PK.js";
import duration from "./duration/ps.js";
import date from "./date/ps-PK.js";
import recurrence from "./recurrence/ps.js";

export default <yuga.LocalePack>{ tag: "ps-PK", packs: [words, duration, date, recurrence] };
