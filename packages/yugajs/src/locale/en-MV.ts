import { type yuga } from "yugajs";
import words from "./words/en-001.js";
import duration from "./duration/en-001.js";
import range from "./range/en-MV.js";

export default <yuga.LocalePack>{ tag: "en-MV", packs: [words, duration, range] };
