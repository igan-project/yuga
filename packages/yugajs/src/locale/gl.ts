import { type yuga } from "yugajs";
import duration from "./duration/gl.js";
import range from "./range/gl.js";
import recurrence from "./recurrence/gl.js";

export default <yuga.LocalePack>{ tag: "gl", packs: [duration, range, recurrence] };
