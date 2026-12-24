import { type yuga } from "yugajs";
import words from "./words/ca-IT.js";
import duration from "./duration/ca.js";
import range from "./range/ca.js";
import recurrence from "./recurrence/ca.js";

export default <yuga.LocalePack>{ tag: "ca-IT", packs: [words, duration, range, recurrence] };
