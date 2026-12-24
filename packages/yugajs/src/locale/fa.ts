import { type yuga } from "yugajs";
import words from "./words/fa.js";
import duration from "./duration/fa.js";
import range from "./range/fa.js";
import recurrence from "./recurrence/fa.js";

export default <yuga.LocalePack>{ tag: "fa", packs: [words, duration, range, recurrence] };
