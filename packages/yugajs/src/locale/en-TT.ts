import { type yuga } from "yugajs";
import words from "./words/en-TT.js";
import duration from "./duration/en-TT.js";
import range from "./range/en-001.js";

export default <yuga.LocalePack>{ tag: "en-TT", packs: [words, duration, range] };
