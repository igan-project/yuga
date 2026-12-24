import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-KW.js";
import range from "./range/ar-KW.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-KW", packs: [words, duration, range, recurrence] };
