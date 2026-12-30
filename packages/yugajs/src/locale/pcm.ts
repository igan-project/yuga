import { type yuga } from "yugajs";
import words from "./words/pcm.js";
import date from "./date/pcm.js";
import recurrence from "./recurrence/pcm.js";

export default <yuga.LocalePack>{ tag: "pcm", packs: [words, date, recurrence] };
