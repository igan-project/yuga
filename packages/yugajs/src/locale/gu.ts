import { type yuga } from "yugajs";
import words from "./words/gu.js";
import duration from "./duration/gu.js";
import range from "./range/gu.js";
import recurrence from "./recurrence/gu.js";

export default <yuga.LocalePack>{ tag: "gu", packs: [words, duration, range, recurrence] };
