import { type yuga } from "yugajs";
import words from "./words/ku.js";
import date from "./date/ku.js";

export default <yuga.LocalePack>{ tag: "ku", packs: [words, date] };
