import { type yuga } from "yugajs";
import words from "./words/ky.js";
import range from "./range/ky.js";
import recurrence from "./recurrence/ky.js";

export default <yuga.LocalePack>{ tag: "ky", packs: [words, range, recurrence] };
