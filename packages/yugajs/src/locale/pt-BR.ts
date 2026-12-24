import { type yuga } from "yugajs";
import duration from "./duration/pt-BR.js";
import range from "./range/pt.js";
import recurrence from "./recurrence/pt.js";

export default <yuga.LocalePack>{ tag: "pt-BR", packs: [duration, range, recurrence] };
