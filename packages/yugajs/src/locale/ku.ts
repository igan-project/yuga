import { type yuga } from "yugajs";
import words from "./words/ku.js";
import range from "./range/ku.js";

export default <yuga.LocalePack>{ tag: "ku", packs: [words, range] };
