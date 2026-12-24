import { type yuga } from "yugajs";
import words from "./words/kn.js";
import duration from "./duration/kn.js";
import range from "./range/kn.js";
import recurrence from "./recurrence/kn.js";

export default <yuga.LocalePack>{ tag: "kn", packs: [words, duration, range, recurrence] };
