import { type yuga } from "yugajs";
import words from "./words/am.js";
import duration from "./duration/am.js";
import range from "./range/am.js";
import recurrence from "./recurrence/am.js";

export default <yuga.LocalePack>{ tag: "am", packs: [words, duration, range, recurrence] };
