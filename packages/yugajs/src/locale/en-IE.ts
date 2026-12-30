import { type yuga } from "yugajs";
import words from "./words/en-IE.js";
import duration from "./duration/en-IE.js";
import date from "./date/en-IE.js";

export default <yuga.LocalePack>{ tag: "en-IE", packs: [words, duration, date] };
