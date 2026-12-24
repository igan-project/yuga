import { type yuga } from "yugajs";
import words from "./words/sr.js";
import range from "./range/sr.js";
import recurrence from "./recurrence/sr.js";

export default <yuga.LocalePack>{ tag: "sr", packs: [words, range, recurrence] };
