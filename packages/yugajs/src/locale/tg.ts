import { type yuga } from "yugajs";
import words from "./words/tg.js";
import duration from "./duration/tg.js";
import date from "./date/tg.js";

export default <yuga.LocalePack>{ tag: "tg", packs: [words, duration, date] };
