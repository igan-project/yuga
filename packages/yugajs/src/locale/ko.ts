import { type yuga } from "yugajs";
import range from "./range/ko.js";
import recurrence from "./recurrence/ko.js";

export default <yuga.LocalePack>{ tag: "ko", packs: [range, recurrence] };
