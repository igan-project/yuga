import { type yuga } from "yugajs";
import words from "./words/vi.js";
import duration from "./duration/vi.js";
import range from "./range/vi.js";
import recurrence from "./recurrence/vi.js";

export default <yuga.LocalePack>{ tag: "vi", packs: [words, duration, range, recurrence] };
