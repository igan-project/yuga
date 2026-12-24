import { type yuga } from "yugajs";
import words from "./words/tg.js";
import duration from "./duration/tg.js";
import range from "./range/tg.js";

export default <yuga.LocalePack>{ tag: "tg", packs: [words, duration, range] };
