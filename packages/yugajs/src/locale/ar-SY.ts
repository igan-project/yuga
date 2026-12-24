import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SY.js";
import range from "./range/ar-SY.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SY", packs: [words, duration, range, recurrence] };
