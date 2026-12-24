import { type yuga } from "yugajs";
import words from "./words/fr-CA.js";
import duration from "./duration/fr-CA.js";
import range from "./range/fr-CA.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-CA", packs: [words, duration, range, recurrence] };
