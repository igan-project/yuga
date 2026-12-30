import { type yuga } from "yugajs";
import words from "./words/kn.js";
import duration from "./duration/kn.js";
import date from "./date/kn.js";
import recurrence from "./recurrence/kn.js";

export default <yuga.LocalePack>{ tag: "kn", packs: [words, duration, date, recurrence] };
