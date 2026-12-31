import { type yuga } from "yugajs";
import words from "./words/en-CH.js";
import duration from "./duration/en-001.js";
import date from "./date/en-CH.js";

export default <yuga.LocalePack>{ tag: "en-CH", packs: [words, duration, date] };
