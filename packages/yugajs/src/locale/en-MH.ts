import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-MH.js";

export default <yuga.LocalePack>{ tag: "en-MH", packs: [duration, date] };
