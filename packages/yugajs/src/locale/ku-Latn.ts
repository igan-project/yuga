import { type yuga } from "yugajs";
import words from "./words/ku.js";
import date from "./date/ku-Latn.js";

export default <yuga.LocalePack>{ tag: "ku-Latn", packs: [words, date] };
