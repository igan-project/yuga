import { type yuga } from "yugajs";
import words from "./words/en-ID.js";
import duration from "./duration/en-001.js";
import range from "./range/en-ID.js";

export default <yuga.LocalePack>{ tag: "en-ID", packs: [words, duration, range] };
