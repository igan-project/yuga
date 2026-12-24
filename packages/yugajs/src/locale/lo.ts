import { type yuga } from "yugajs";
import words from "./words/lo.js";
import duration from "./duration/lo.js";
import range from "./range/lo.js";
import recurrence from "./recurrence/lo.js";

export default <yuga.LocalePack>{ tag: "lo", packs: [words, duration, range, recurrence] };
