import { type yuga } from "yugajs";
import duration from "./duration/tg.js";
import range from "./range/tg.js";

export default <yuga.LocalePack>{ tag: "tg", packs: [duration, range] };
