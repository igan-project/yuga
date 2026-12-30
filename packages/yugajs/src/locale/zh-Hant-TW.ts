import { type yuga } from "yugajs";
import words from "./words/zh-Hant.js";
import duration from "./duration/zh-TW.js";
import date from "./date/zh-TW.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-TW", packs: [words, duration, date, recurrence] };
