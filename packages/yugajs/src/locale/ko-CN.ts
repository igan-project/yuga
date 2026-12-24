import { type yuga } from "yugajs";
import range from "./range/ko-CN.js";
import recurrence from "./recurrence/ko.js";

export default <yuga.LocalePack>{ tag: "ko-CN", packs: [range, recurrence] };
