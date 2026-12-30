import { type yuga } from "yugajs";
import words from "./words/yue-Hans.js";
import date from "./date/yue-Hans-CN.js";
import recurrence from "./recurrence/yue-Hans.js";

export default <yuga.LocalePack>{ tag: "yue-Hans-CN", packs: [words, date, recurrence] };
