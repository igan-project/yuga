import { type yuga } from "yugajs";
import words from "./words/ar-IL.js";
import duration from "./duration/ar-IL.js";
import range from "./range/ar-IL.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-IL", packs: [words, duration, range, recurrence] };
