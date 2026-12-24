import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SS.js";
import range from "./range/ar-SS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SS", packs: [words, duration, range, recurrence] };
