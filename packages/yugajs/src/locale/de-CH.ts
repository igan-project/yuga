import { type yuga } from "yugajs";
import duration from "./duration/de-CH.js";
import range from "./range/de.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-CH", packs: [duration, range, recurrence] };
