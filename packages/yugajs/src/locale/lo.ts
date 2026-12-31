import { type yuga } from "yugajs";
import words from "./words/lo.js";
import duration from "./duration/lo.js";
import date from "./date/lo.js";
import recurrence from "./recurrence/lo.js";

export default <yuga.LocalePack>{ tag: "lo", packs: [words, duration, date, recurrence] };
