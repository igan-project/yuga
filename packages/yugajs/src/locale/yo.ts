import { type yuga } from "yugajs";
import words from "./words/yo.js";
import duration from "./duration/yo.js";
import range from "./range/yo.js";
import recurrence from "./recurrence/yo.js";

export default <yuga.LocalePack>{ tag: "yo", packs: [words, duration, range, recurrence] };
