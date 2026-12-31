import { type yuga } from "yugajs";
import words from "./words/en-ID.js";
import duration from "./duration/en-001.js";
import date from "./date/en-ID.js";

export default <yuga.LocalePack>{ tag: "en-ID", packs: [words, duration, date] };
