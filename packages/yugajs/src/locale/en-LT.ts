import { type yuga } from "yugajs";
import words from "./words/en-150.js";
import duration from "./duration/en-001.js";
import date from "./date/en-LT.js";

export default <yuga.LocalePack>{ tag: "en-LT", packs: [words, duration, date] };
