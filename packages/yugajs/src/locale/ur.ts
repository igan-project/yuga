import { type yuga } from "yugajs";
import words from "./words/ur.js";
import duration from "./duration/ur.js";
import range from "./range/ur.js";
import recurrence from "./recurrence/ur.js";

export default <yuga.LocalePack>{ tag: "ur", packs: [words, duration, range, recurrence] };
