import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar.js";
import range from "./range/ar-DZ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-DZ", packs: [words, duration, range, recurrence] };
