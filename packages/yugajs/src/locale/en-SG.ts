import { type yuga } from "yugajs";
import words from "./words/en-SG.js";
import duration from "./duration/en-SG.js";
import range from "./range/en-SG.js";

export default <yuga.LocalePack>{ tag: "en-SG", packs: [words, duration, range] };
