import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-EG.js";
import range from "./range/ar-EG.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-EG", packs: [words, duration, range, recurrence] };
