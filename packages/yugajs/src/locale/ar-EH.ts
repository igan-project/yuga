import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar.js";
import range from "./range/ar-EH.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-EH", packs: [words, duration, range, recurrence] };
