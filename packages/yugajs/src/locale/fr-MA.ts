import { type yuga } from "yugajs";
import words from "./words/fr-MA.js";
import duration from "./duration/fr.js";
import range from "./range/fr-MA.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-MA", packs: [words, duration, range, recurrence] };
