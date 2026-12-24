import { type yuga } from "yugajs";
import words from "./words/ml.js";
import range from "./range/ml.js";
import recurrence from "./recurrence/ml.js";

export default <yuga.LocalePack>{ tag: "ml", packs: [words, range, recurrence] };
