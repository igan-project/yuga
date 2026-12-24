import { type yuga } from "yugajs";
import words from "./words/en-IN.js";
import duration from "./duration/en-IN.js";
import range from "./range/en-IN.js";

export default <yuga.LocalePack>{ tag: "en-IN", packs: [words, duration, range] };
