import { type yuga } from "yugajs";
import duration from "./duration/en.js";
import date from "./date/en-US.js";

export default <yuga.LocalePack>{ tag: "en-US", packs: [duration, date] };
