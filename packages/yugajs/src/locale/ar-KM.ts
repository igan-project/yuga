import { type yuga } from "yugajs";
import words from "./words/ar-KM.js";
import duration from "./duration/ar-KM.js";
import range from "./range/ar-KM.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-KM", packs: [words, duration, range, recurrence] };
