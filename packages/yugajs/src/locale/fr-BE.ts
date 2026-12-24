import { type yuga } from "yugajs";
import duration from "./duration/fr-BE.js";
import range from "./range/fr.js";
import recurrence from "./recurrence/fr.js";

export default <yuga.LocalePack>{ tag: "fr-BE", packs: [duration, range, recurrence] };
