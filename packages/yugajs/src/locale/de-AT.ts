import { type yuga } from "yugajs";
import duration from "./duration/de-AT.js";
import range from "./range/de.js";
import recurrence from "./recurrence/de.js";

export default <yuga.LocalePack>{ tag: "de-AT", packs: [duration, range, recurrence] };
