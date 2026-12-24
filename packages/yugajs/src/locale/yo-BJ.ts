import { type yuga } from "yugajs";
import words from "./words/yo-BJ.js";
import duration from "./duration/yo-BJ.js";
import range from "./range/yo-BJ.js";
import recurrence from "./recurrence/yo.js";

export default <yuga.LocalePack>{ tag: "yo-BJ", packs: [words, duration, range, recurrence] };
