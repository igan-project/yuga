import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-AE.js";

export default <yuga.LocalePack>{ tag: "en-AE", packs: [duration, date] };
