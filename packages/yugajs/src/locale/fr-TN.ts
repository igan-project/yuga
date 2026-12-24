import { type yuga } from "yugajs";
import duration from "./duration/fr.js";
import range from "./range/fr-TN.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-TN", packs: [duration, range, recurrence] };
