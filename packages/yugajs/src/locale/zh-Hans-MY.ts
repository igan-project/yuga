import { type yuga } from "yugajs";
import words from "./words/zh-Hans-MY.js";
import range from "./range/zh-Hans-MY.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-MY", packs: [words, range, recurrence] };
