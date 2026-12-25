import { type yuga } from "yugajs";
import words from "./words/ku.js";
import range from "./range/ku-Latn-IQ.js";

export default <yuga.LocalePack>{ tag: "ku-Latn-IQ", packs: [words, range] };
