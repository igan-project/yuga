import { type yuga } from "yugajs";
import words from "./words/ku.js";
import date from "./date/ku-TR.js";

export default <yuga.LocalePack>{ tag: "ku-TR", packs: [words, date] };
