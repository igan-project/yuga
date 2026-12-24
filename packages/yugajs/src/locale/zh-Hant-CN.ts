import { type yuga } from "yugajs";
import words from "./words/zh-Hant-CN.js";
import duration from "./duration/zh-Hant.js";
import range from "./range/zh-Hant.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-CN", packs: [words, duration, range, recurrence] };
