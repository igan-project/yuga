import { type yuga } from "yugajs";
import words from "./words/en-DK.js";
import duration from "./duration/en-001.js";
import range from "./range/en-DK.js";

export default <yuga.LocalePack>{ tag: "en-DK", packs: [words, duration, range] };
