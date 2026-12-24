import { type yuga } from "yugajs";
import words from "./words/pt-PT.js";
import duration from "./duration/pt-PT.js";
import range from "./range/pt-CH.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-CH", packs: [words, duration, range, recurrence] };
