import { type yuga } from "yugajs";
import words from "./words/zh-Hans-MY.js";
import date from "./date/zh-Hans-MY.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-MY", packs: [words, date, recurrence] };
