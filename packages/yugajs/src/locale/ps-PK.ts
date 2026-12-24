import { type yuga } from "yugajs";
import words from "./words/ps-PK.js";
import duration from "./duration/ps.js";
import range from "./range/ps-PK.js";
import recurrence from "./recurrence/ps.js";

export default <yuga.LocalePack>{ tag: "ps-PK", packs: [words, duration, range, recurrence] };
