import { type yuga } from "yugajs";
import duration from "./duration/ms.js";
import date from "./date/ms-SG.js";
import recurrence from "./recurrence/ms.js";

export default <yuga.LocalePack>{ tag: "ms-SG", packs: [duration, date, recurrence] };
