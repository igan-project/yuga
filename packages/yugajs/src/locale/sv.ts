import { type yuga } from "yugajs";
import words from "./words/sv.js";
import duration from "./duration/sv.js";
import range from "./range/sv.js";
import recurrence from "./recurrence/sv.js";

export default <yuga.LocalePack>{ tag: "sv", packs: [words, duration, range, recurrence] };
