import { type yuga } from "yugajs";
import duration from "./duration/ar-IQ.js";
import range from "./range/ar-IQ.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-IQ", packs: [duration, range, recurrence] };
