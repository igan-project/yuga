import { type yuga } from "yugajs";
import words from "./words/zh-Hans-HK.js";
import range from "./range/zh-Hans-HK.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-HK", packs: [words, range, recurrence] };
