import { type yuga } from "yugajs";
import words from "./words/nn.js";
import duration from "./duration/nn.js";
import range from "./range/nn.js";
import recurrence from "./recurrence/nn.js";

export default <yuga.LocalePack>{ tag: "nn", packs: [words, duration, range, recurrence] };
