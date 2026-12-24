import { type yuga } from "yugajs";
import words from "./words/en-JP.js";
import duration from "./duration/en.js";
import range from "./range/en-JP.js";

export default <yuga.LocalePack>{ tag: "en-JP", packs: [words, duration, range] };
