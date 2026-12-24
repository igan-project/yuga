import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-BH.js";
import range from "./range/ar-BH.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-BH", packs: [words, duration, range, recurrence] };
