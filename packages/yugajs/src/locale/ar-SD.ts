import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SD.js";
import range from "./range/ar-SD.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SD", packs: [words, duration, range, recurrence] };
