import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-ER.js";
import range from "./range/ar-ER.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-ER", packs: [words, duration, range, recurrence] };
