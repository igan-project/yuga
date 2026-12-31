import { type yuga } from "yugajs";
import words from "./words/zh-Hans-HK.js";
import date from "./date/zh-Hans-HK.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-HK", packs: [words, date, recurrence] };
