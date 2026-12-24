import { type yuga } from "yugajs";
import words from "./words/no.js";
import duration from "./duration/no.js";
import range from "./range/no.js";
import recurrence from "./recurrence/no.js";

export default <yuga.LocalePack>{ tag: "no", packs: [words, duration, range, recurrence] };
