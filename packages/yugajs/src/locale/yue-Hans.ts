import { type yuga } from "yugajs";
import words from "./words/yue-Hans.js";
import range from "./range/yue-Hans.js";
import recurrence from "./recurrence/yue-Hans.js";

export default <yuga.LocalePack>{ tag: "yue-Hans", packs: [words, range, recurrence] };
