import { type yuga } from "yugajs";
import range from "./range/uz.js";
import recurrence from "./recurrence/uz.js";

export default <yuga.LocalePack>{ tag: "uz", packs: [range, recurrence] };
