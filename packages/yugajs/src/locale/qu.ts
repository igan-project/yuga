import { type yuga } from "yugajs";
import range from "./range/qu.js";
import recurrence from "./recurrence/qu.js";

export default <yuga.LocalePack>{ tag: "qu", packs: [range, recurrence] };
