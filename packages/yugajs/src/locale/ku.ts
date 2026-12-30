import { type yuga } from "yugajs";
import words from "./words/ku.js";
import date from "./date/ku-Latn.js";

export default <yuga.LocalePack>{ tag: "ku", packs: [words, date] };
