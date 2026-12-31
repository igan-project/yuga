import { type yuga } from "yugajs";
import words from "./words/en-NZ.js";
import duration from "./duration/en-NZ.js";
import date from "./date/en-NZ.js";

export default <yuga.LocalePack>{ tag: "en-NZ", packs: [words, duration, date] };
