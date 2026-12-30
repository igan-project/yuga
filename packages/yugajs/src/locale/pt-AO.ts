import { type yuga } from "yugajs";
import words from "./words/pt-PT.js";
import duration from "./duration/pt-AO.js";
import date from "./date/pt-AO.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-AO", packs: [words, duration, date, recurrence] };
