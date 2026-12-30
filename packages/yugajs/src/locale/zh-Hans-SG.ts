import { type yuga } from "yugajs";
import words from "./words/zh-Hans-SG.js";
import date from "./date/zh-SG.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-SG", packs: [words, date, recurrence] };
