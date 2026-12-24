import { type yuga } from "yugajs";
import words from "./words/pt-PT.js";
import duration from "./duration/pt-PT.js";
import range from "./range/pt-GQ.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-GQ", packs: [words, duration, range, recurrence] };
