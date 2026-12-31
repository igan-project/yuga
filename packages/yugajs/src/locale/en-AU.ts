import { type yuga } from "yugajs";
import words from "./words/en-AU.js";
import duration from "./duration/en-AU.js";
import date from "./date/en-AU.js";

export default <yuga.LocalePack>{ tag: "en-AU", packs: [words, duration, date] };
