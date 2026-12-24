import { type yuga } from "yugajs";
import words from "./words/en-FI.js";
import duration from "./duration/en-001.js";
import range from "./range/en-FI.js";

export default <yuga.LocalePack>{ tag: "en-FI", packs: [words, duration, range] };
