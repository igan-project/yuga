import { type yuga } from "yugajs";
import words from "./words/hi-Latn.js";
import duration from "./duration/hi-Latn.js";
import range from "./range/hi-Latn.js";
import recurrence from "./recurrence/hi-Latn.js";

export default <yuga.LocalePack>{ tag: "hi-Latn", packs: [words, duration, range, recurrence] };
