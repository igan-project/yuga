import { type yuga } from "yugajs";
import words from "./words/hi.js";
import duration from "./duration/hi.js";
import range from "./range/hi.js";
import recurrence from "./recurrence/hi.js";

export default <yuga.LocalePack>{ tag: "hi", packs: [words, duration, range, recurrence] };
