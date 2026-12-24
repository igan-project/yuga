import { type yuga } from "yugajs";
import words from "./words/yue-Hant-CN.js";
import range from "./range/yue-Hant-CN.js";
import recurrence from "./recurrence/yue.js";

export default <yuga.LocalePack>{ tag: "yue-Hant-CN", packs: [words, range, recurrence] };
