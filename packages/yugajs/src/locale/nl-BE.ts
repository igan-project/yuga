import { type yuga } from "yugajs";
import words from "./words/nl.js";
import range from "./range/nl-BE.js";
import recurrence from "./recurrence/nl.js";

export default <yuga.LocalePack>{ tag: "nl-BE", packs: [words, range, recurrence] };
