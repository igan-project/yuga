import { type yuga } from "yugajs";
import words from "./words/en-001.js";
import duration from "./duration/en-001.js";
import range from "./range/en-PN.js";

export default <yuga.LocalePack>{ tag: "en-PN", packs: [words, duration, range] };
