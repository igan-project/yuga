import { type yuga } from "yugajs";
import words from "./words/en-001.js";
import duration from "./duration/en-001.js";
import range from "./range/en-MG.js";

export default <yuga.LocalePack>{ tag: "en-MG", packs: [words, duration, range] };
