import { type yuga } from "yugajs";
import words from "./words/en-150.js";
import duration from "./duration/en-001.js";
import range from "./range/en-PL.js";

export default <yuga.LocalePack>{ tag: "en-PL", packs: [words, duration, range] };
