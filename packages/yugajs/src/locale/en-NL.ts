import { type yuga } from "yugajs";
import words from "./words/en-150.js";
import duration from "./duration/en-001.js";
import range from "./range/en-NL.js";

export default <yuga.LocalePack>{ tag: "en-NL", packs: [words, duration, range] };
