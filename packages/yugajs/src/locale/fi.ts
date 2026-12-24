import { type yuga } from "yugajs";
import words from "./words/fi.js";
import duration from "./duration/fi.js";
import range from "./range/fi.js";
import recurrence from "./recurrence/fi.js";

export default <yuga.LocalePack>{ tag: "fi", packs: [words, duration, range, recurrence] };
