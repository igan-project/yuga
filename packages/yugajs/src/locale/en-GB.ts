import { type yuga } from "yugajs";
import words from "./words/en-GB.js";
import duration from "./duration/en-GB.js";
import range from "./range/en-GB.js";

export default <yuga.LocalePack>{ tag: "en-GB", packs: [words, duration, range] };
