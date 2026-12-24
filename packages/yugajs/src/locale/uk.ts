import { type yuga } from "yugajs";
import duration from "./duration/uk.js";
import range from "./range/uk.js";
import recurrence from "./recurrence/uk.js";

export default <yuga.LocalePack>{ tag: "uk", packs: [duration, range, recurrence] };
