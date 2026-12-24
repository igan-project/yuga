import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-TD.js";
import range from "./range/ar-TD.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-TD", packs: [words, duration, range, recurrence] };
