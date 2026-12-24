import { type yuga } from "yugajs";
import words from "./words/ig.js";
import duration from "./duration/ig.js";
import range from "./range/ig.js";
import recurrence from "./recurrence/ig.js";

export default <yuga.LocalePack>{ tag: "ig", packs: [words, duration, range, recurrence] };
