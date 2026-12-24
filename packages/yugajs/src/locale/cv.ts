import { type yuga } from "yugajs";
import words from "./words/cv.js";
import range from "./range/cv.js";
import recurrence from "./recurrence/cv.js";

export default <yuga.LocalePack>{ tag: "cv", packs: [words, range, recurrence] };
