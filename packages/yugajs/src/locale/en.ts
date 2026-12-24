import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import range from "./range/en.js";

export default <yuga.LocalePack>{ tag: "en", packs: [duration, range] };
