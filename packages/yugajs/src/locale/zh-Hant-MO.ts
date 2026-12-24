import { type yuga } from "yugajs";
import words from "./words/zh-HK.js";
import duration from "./duration/zh-HK.js";
import range from "./range/zh-MO.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-MO", packs: [words, duration, range, recurrence] };
