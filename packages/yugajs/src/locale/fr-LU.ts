import { type yuga } from "yugajs";
import duration from "./duration/fr-LU.js";
import range from "./range/fr.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-LU", packs: [duration, range, recurrence] };
