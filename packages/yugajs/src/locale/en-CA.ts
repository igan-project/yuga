import { type yuga } from "yugajs";
import words from "./words/en-CA.js";
import duration from "./duration/en-CA.js";
import range from "./range/en-CA.js";

export default <yuga.LocalePack>{ tag: "en-CA", packs: [words, duration, range] };
