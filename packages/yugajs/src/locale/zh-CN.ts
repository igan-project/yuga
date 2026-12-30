import { type yuga } from "yugajs";
import words from "./words/zh.js";
import date from "./date/zh-CN.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-CN", packs: [words, date, recurrence] };
