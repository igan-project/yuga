import { type yuga } from "yugajs";
import words from "./words/hr.js";
import duration from "./duration/hr.js";
import range from "./range/hr.js";
import recurrence from "./recurrence/hr.js";

export default <yuga.LocalePack>{ tag: "hr", packs: [words, duration, range, recurrence] };
