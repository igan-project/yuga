import { type yuga } from "yugajs";
import words from "./words/yue.js";
import range from "./range/yue.js";
import recurrence from "./recurrence/yue.js";

export default <yuga.LocalePack>{ tag: "yue", packs: [words, range, recurrence] };
