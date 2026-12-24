import { type yuga } from "yugajs";
import words from "./words/en-150.js";
import duration from "./duration/en-001.js";
import range from "./range/en-EE.js";

export default <yuga.LocalePack>{ tag: "en-EE", packs: [words, duration, range] };
