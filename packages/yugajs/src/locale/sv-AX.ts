import { type yuga } from "yugajs";
import words from "./words/sv-AX.js";
import duration from "./duration/sv.js";
import date from "./date/sv-AX.js";
import recurrence from "./recurrence/sv.js";

export default <yuga.LocalePack>{ tag: "sv-AX", packs: [words, duration, date, recurrence] };
