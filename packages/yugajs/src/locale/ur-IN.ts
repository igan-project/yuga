import { type yuga } from "yugajs";
import words from "./words/ur.js";
import duration from "./duration/ur.js";
import range from "./range/ur-IN.js";
import recurrence from "./recurrence/ur.js";

export default <yuga.LocalePack>{ tag: "ur-IN", packs: [words, duration, range, recurrence] };
