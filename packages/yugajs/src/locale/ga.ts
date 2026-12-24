import { type yuga } from "yugajs";
import words from "./words/ga.js";
import range from "./range/ga.js";
import recurrence from "./recurrence/ga.js";

export default <yuga.LocalePack>{ tag: "ga", packs: [words, range, recurrence] };
