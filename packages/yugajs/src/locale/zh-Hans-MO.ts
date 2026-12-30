import { type yuga } from "yugajs";
import words from "./words/zh-Hans-MO.js";
import date from "./date/zh-Hans-MO.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-MO", packs: [words, date, recurrence] };
