import { type yuga } from "yugajs";
import words from "./words/te.js";
import range from "./range/te.js";
import recurrence from "./recurrence/te.js";

export default <yuga.LocalePack>{ tag: "te", packs: [words, range, recurrence] };
