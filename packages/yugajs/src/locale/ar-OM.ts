import { type yuga } from "yugajs";
import words from "./words/ar.js";
import duration from "./duration/ar-OM.js";
import range from "./range/ar-OM.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-OM", packs: [words, duration, range, recurrence] };
