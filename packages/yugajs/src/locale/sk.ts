import { type yuga } from "yugajs";
import words from "./words/sk.js";
import duration from "./duration/sk.js";
import range from "./range/sk.js";
import recurrence from "./recurrence/sk.js";

export default <yuga.LocalePack>{ tag: "sk", packs: [words, duration, range, recurrence] };
