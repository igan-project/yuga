import { type yuga } from "yugajs";
import words from "./words/rw.js";
import range from "./range/rw.js";

export default <yuga.LocalePack>{ tag: "rw", packs: [words, range] };
