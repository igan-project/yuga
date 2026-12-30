import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-GU.js";

export default <yuga.LocalePack>{ tag: "en-GU", packs: [duration, date] };
