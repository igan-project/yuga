import { type yuga } from "yugajs";
import words from "./words/ca-AD.js";
import duration from "./duration/ca.js";
import range from "./range/ca.js";
import recurrence from "./recurrence/ca.js";

export default <yuga.LocalePack>{ tag: "ca-AD", packs: [words, duration, range, recurrence] };
