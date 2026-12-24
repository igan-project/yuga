import { type yuga } from "yugajs";
import words from "./words/hr-BA.js";
import duration from "./duration/hr.js";
import range from "./range/hr-BA.js";
import recurrence from "./recurrence/hr.js";

export default <yuga.LocalePack>{ tag: "hr-BA", packs: [words, duration, range, recurrence] };
