import { type yuga } from "yugajs";
import words from "./words/pcm.js";
import range from "./range/pcm.js";
import recurrence from "./recurrence/pcm.js";

export default <yuga.LocalePack>{ tag: "pcm", packs: [words, range, recurrence] };
