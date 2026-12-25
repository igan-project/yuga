import { type yuga } from "yugajs";
import words from "./words/be.js";
import range from "./range/be.js";
import recurrence from "./recurrence/be.js";

export default <yuga.LocalePack>{ tag: "be", packs: [words, range, recurrence] };
