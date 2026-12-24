import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-DJ.js";
import range from "./range/ar-DJ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-DJ", packs: [words, duration, range, recurrence] };
