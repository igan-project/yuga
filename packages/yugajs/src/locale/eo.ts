import { type yuga } from "yugajs";
import words from "./words/eo.js";
import range from "./range/eo.js";

export default <yuga.LocalePack>{ tag: "eo", packs: [words, range] };
