import { type yuga } from "yugajs";
import words from "./words/en-NZ.js";
import duration from "./duration/en-NZ.js";
import range from "./range/en-NZ.js";

export default <yuga.LocalePack>{ tag: "en-NZ", packs: [words, duration, range] };
