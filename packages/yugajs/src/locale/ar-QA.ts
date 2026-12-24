import { type yuga } from "yugajs";
import duration from "./duration/ar-QA.js";
import range from "./range/ar-QA.js";
import recurrence from "./recurrence/ar.js";

export default <yuga.LocalePack>{ tag: "ar-QA", packs: [duration, range, recurrence] };
