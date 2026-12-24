import { type yuga } from "yugajs";
import duration from "./duration/ms.js";
import range from "./range/ms-BN.js";
import recurrence from "./recurrence/ms.js";

export default <yuga.LocalePack>{ tag: "ms-BN", packs: [duration, range, recurrence] };
