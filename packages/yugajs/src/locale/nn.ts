import { type yuga } from "yugajs";
import words from "./words/nn.js";
import duration from "./duration/nn.js";
import date from "./date/nn.js";
import recurrence from "./recurrence/nn.js";

export default <yuga.LocalePack>{ tag: "nn", packs: [words, duration, date, recurrence] };
