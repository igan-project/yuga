import { type yuga } from "yugajs";
import words from "./words/sr-Latn.js";
import range from "./range/sr-Latn.js";
import recurrence from "./recurrence/sr-Latn.js";

export default <yuga.LocalePack>{ tag: "sr-Latn", packs: [words, range, recurrence] };
