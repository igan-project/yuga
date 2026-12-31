import { type yuga } from "yugajs";
import words from "./words/en-SE.js";
import duration from "./duration/en-001.js";
import date from "./date/en-SE.js";

export default <yuga.LocalePack>{ tag: "en-SE", packs: [words, duration, date] };
