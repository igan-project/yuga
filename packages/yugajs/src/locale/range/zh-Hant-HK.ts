import { type yuga } from "yugajs";
import base from "./zh-HK.js";
import serves from "../serves/zh-Hant-HK.js";

export default <yuga.RangePack>{ ...base, tag: "zh-Hant-HK", serves };
