import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-BI.js";

export default <yuga.LocalePack>{ tag: "en-BI", packs: [duration, date] };
