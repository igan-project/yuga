import { type yuga } from "yugajs";
import words from "./words/ar-LB.js";
import duration from "./duration/ar-LB.js";
import range from "./range/ar-LB.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-LB", packs: [words, duration, range, recurrence] };
