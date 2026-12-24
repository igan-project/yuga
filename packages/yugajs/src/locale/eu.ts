import { type yuga } from "yugajs";
import range from "./range/eu.js";
import recurrence from "./recurrence/eu.js";

export default <yuga.LocalePack>{ tag: "eu", packs: [range, recurrence] };
