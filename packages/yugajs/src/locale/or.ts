import { type yuga } from "yugajs";
import words from "./words/or.js";
import range from "./range/or.js";
import recurrence from "./recurrence/or.js";

export default <yuga.LocalePack>{ tag: "or", packs: [words, range, recurrence] };
