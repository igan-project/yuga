import { type yuga } from "yugajs";
import words from "./words/en-TT.js";
import duration from "./duration/en-TT.js";
import date from "./date/en-001.js";

export default <yuga.LocalePack>{ tag: "en-TT", packs: [words, duration, date] };
