import { type yuga } from "yugajs";
import words from "./words/zh-Hans-SG.js";
import range from "./range/zh-SG.js";
import recurrence from "./recurrence/zh.js";

export default <yuga.LocalePack>{ tag: "zh-Hans-SG", packs: [words, range, recurrence] };
