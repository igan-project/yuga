import { type yuga } from "yugajs";
import words from "./words/zh-Hant.js";
import duration from "./duration/zh-Hant.js";
import date from "./date/zh-Hant-TW.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant", packs: [words, duration, date, recurrence] };
