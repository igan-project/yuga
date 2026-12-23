import { type yuga } from "yugajs";
import { build } from "../../addons/duration-format/build.js";

export default <yuga.DurationFormatPack>{
  duration: build({ l: { h: "{0} ঘণ্টা" }, s: { h: "{0} ঘণ্টা" } }),
};
