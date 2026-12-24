import { type yuga } from "yugajs";
import range from "./range/ml.js";
import recurrence from "./recurrence/ml.js";

export default <yuga.LocalePack>{ tag: "ml", packs: [range, recurrence] };
