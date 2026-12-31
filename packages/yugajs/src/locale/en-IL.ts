import { type yuga } from "yugajs";
import words from "./words/en-IL.js";
import duration from "./duration/en-IL.js";
import date from "./date/en-IL.js";

export default <yuga.LocalePack>{ tag: "en-IL", packs: [words, duration, date] };
