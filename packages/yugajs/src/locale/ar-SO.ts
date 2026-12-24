import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-SO.js";
import range from "./range/ar-SO.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-SO", packs: [words, duration, range, recurrence] };
