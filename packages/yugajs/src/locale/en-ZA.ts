import { type yuga } from "yugajs";
import words from "./words/en-ZA.js";
import duration from "./duration/en-ZA.js";
import range from "./range/en-ZA.js";

export default <yuga.LocalePack>{ tag: "en-ZA", packs: [words, duration, range] };
