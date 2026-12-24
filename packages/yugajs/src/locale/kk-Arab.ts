import { type yuga } from "yugajs";
import words from "./words/kk-Arab.js";
import range from "./range/kk-Arab.js";
import recurrence from "./recurrence/kk-Arab.js";

export default <yuga.LocalePack>{ tag: "kk-Arab", packs: [words, range, recurrence] };
