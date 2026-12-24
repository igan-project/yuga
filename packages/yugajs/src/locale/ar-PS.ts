import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-PS.js";
import range from "./range/ar-PS.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-PS", packs: [words, duration, range, recurrence] };
