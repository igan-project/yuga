import { type yuga } from "yugajs";
import words from "./words/kok.js";
import range from "./range/kok.js";
import recurrence from "./recurrence/kok.js";

export default <yuga.LocalePack>{ tag: "kok", packs: [words, range, recurrence] };
