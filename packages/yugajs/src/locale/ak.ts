import { type yuga } from "yugajs";
import words from "./words/ak.js";
import range from "./range/ak.js";
import recurrence from "./recurrence/ak.js";

export default <yuga.LocalePack>{ tag: "ak", packs: [words, range, recurrence] };
