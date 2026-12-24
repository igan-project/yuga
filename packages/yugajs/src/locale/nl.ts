import { type yuga } from "yugajs";
import words from "./words/nl.js";
import range from "./range/nl.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl", packs: [words, range, recurrence] };
