import { type yuga } from "yugajs";
import words from "./words/bn-IN.js";
import duration from "./duration/bn.js";
import range from "./range/bn-IN.js";
import recurrence from "./recurrence/bn.js";

export default <yuga.LocalePack>{ tag: "bn-IN", packs: [words, duration, range, recurrence] };
