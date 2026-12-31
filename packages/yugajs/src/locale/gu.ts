import { type yuga } from "yugajs";
import words from "./words/gu.js";
import duration from "./duration/gu.js";
import date from "./date/gu.js";
import recurrence from "./recurrence/gu.js";

export default <yuga.LocalePack>{ tag: "gu", packs: [words, duration, date, recurrence] };
