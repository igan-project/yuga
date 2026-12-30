import { type yuga } from "yugajs";
import words from "./words/zh.js";
import date from "./date/zh-Hans.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans", packs: [words, date, recurrence] };
