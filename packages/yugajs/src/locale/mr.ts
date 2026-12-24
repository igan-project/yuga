import { type yuga } from "yugajs";
import words from "./words/mr.js";
import duration from "./duration/mr.js";
import range from "./range/mr.js";
import recurrence from "./recurrence/mr.js";

export default <yuga.LocalePack>{ tag: "mr", packs: [words, duration, range, recurrence] };
