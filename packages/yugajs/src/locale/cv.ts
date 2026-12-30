import { type yuga } from "yugajs";
import words from "./words/cv.js";
import date from "./date/cv.js";
import recurrence from "./recurrence/cv.js";

export default <yuga.LocalePack>{ tag: "cv", packs: [words, date, recurrence] };
