import { type yuga } from "yugajs";
import words from "./words/zh-Hant.js";
import duration from "./duration/zh-Hant.js";
import range from "./range/zh-Hant-MY.js";
import recurrence from "./recurrence/zh-Hant.js";

export default <yuga.LocalePack>{ tag: "zh-Hant-MY", packs: [words, duration, range, recurrence] };
