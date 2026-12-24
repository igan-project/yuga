import { type yuga } from "yugajs";
import words from "./words/tr.js";
import duration from "./duration/tr.js";
import range from "./range/tr-CY.js";
import recurrence from "./recurrence/tr.js";

export default <yuga.LocalePack>{ tag: "tr-CY", packs: [words, duration, range, recurrence] };
