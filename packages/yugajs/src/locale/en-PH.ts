import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-PH.js";

export default <yuga.LocalePack>{ tag: "en-PH", packs: [duration, date] };
