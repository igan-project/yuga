import { type yuga } from "yugajs";
import words from "./words/qu.js";
import range from "./range/qu.js";
import recurrence from "./recurrence/qu.js";

export default <yuga.LocalePack>{ tag: "qu", packs: [words, range, recurrence] };
