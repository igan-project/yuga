import { type yuga } from "yugajs";
import duration from "./duration/af.js";
import range from "./range/af-NA.js";
import recurrence from "./recurrence/af.js";

export default <yuga.LocalePack>{ tag: "af-NA", packs: [duration, range, recurrence] };
